import { MatAutocompleteModule } from "@angular/material/autocomplete";
import { ChangeDetectorRef, Component, inject } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { CommonModule } from "@angular/common";
import { HttpClient, HttpHeaders } from "@angular/common/http";
import { FormsModule } from "@angular/forms";
import { MatButtonModule } from "@angular/material/button";
import { MatCardModule } from "@angular/material/card";
import { MatIconModule } from "@angular/material/icon";
import { MatTooltipModule } from "@angular/material/tooltip";
import { DateAdapter, MAT_DATE_LOCALE, MAT_NATIVE_DATE_FORMATS, provideNativeDateAdapter } from "@angular/material/core";
import { MatDatepickerModule } from "@angular/material/datepicker";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatListModule } from "@angular/material/list";
import { MatInputModule } from "@angular/material/input";
import { MatProgressSpinnerModule } from "@angular/material/progress-spinner";
import { MatSlideToggleModule } from "@angular/material/slide-toggle";
import { WhatsAppSettingsComponent } from "./whatsapp-settings.component";
import { ThemePreferenceComponent } from "./theme-preference.component";
import { EventNoticesComponent } from "./event-notices.component";
import { EventInvitationComponent } from "./event-invitation.component";
import { FeedbackService } from "./feedback.service";
import { BrazilianDateAdapter } from "./brazilian-date-adapter";
import { MatExpansionModule } from "@angular/material/expansion";
import { catchError, EMPTY, exhaustMap, finalize, firstValueFrom, interval, tap, type Observable } from "rxjs";
import Swal from "sweetalert2";

interface ContestHistoryEntry {
  name: string;
  date: string | null;
  coordinator: { name: string };
}

interface DirectoryParticipant {
  id: string;
  name: string;
  contests: ContestHistoryEntry[];
  workedWithCoordinator: boolean;
}

interface RpaTemplateConfig {
  title: string;
  firstStatement: string;
  firstSignature: string;
  secondStatement: string;
  secondSignature: string;
}

const DEFAULT_RPA_TEMPLATE: RpaTemplateConfig = {
  title: "Recibo de Pagamento a Autônomo",
  firstStatement:
    "Referente ao pagamento de {{valor_base}} pela função {{funcao}} no evento {{evento}}.",
  firstSignature: "Assinatura do(a) prestador(a) de serviço",
  secondStatement:
    "Valor total do pagamento: {{valor_total}}, incluindo {{adicional}} de adicional. Status: {{status}}.",
  secondSignature: "Assinatura do(a) responsável pelo pagamento",
};

interface BoardMember {
  id: string;
  name: string;
  phone: string | null;
}

interface BoardAccount extends BoardMember {
  email: string;
}

interface BoardEventReport {
  id: string;
  name: string;
  organizer: string | null;
  date: string | null;
  present: number;
  absent: number;
}

@Component({
  selector: "app-root",
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatCardModule,
    MatIconModule,
    MatTooltipModule,
    MatExpansionModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatInputModule,
    MatAutocompleteModule,
    MatListModule,
    MatProgressSpinnerModule,
    MatSlideToggleModule,
    ThemePreferenceComponent,
    WhatsAppSettingsComponent,
    EventInvitationComponent,
    EventNoticesComponent,
  ],

  providers: [
    provideNativeDateAdapter({
      ...MAT_NATIVE_DATE_FORMATS,
      display: {
        ...MAT_NATIVE_DATE_FORMATS.display,
        dateInput: { day: "2-digit", month: "2-digit", year: "numeric" },
      },
    }),
    { provide: MAT_DATE_LOCALE, useValue: "pt-BR" },
    { provide: DateAdapter, useClass: BrazilianDateAdapter },
  ],
  styles: [
    `
      .location-toolbar {
        display: flex;
        justify-content: flex-end;
        width: 100%;
        margin: 0 0 16px;
      }

      .venue-header,
      .structure-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        width: 100%;
        box-sizing: border-box;
      }

      .venue-info,
      .structure-info {
        flex: 1 1 auto;
        min-width: 0;
      }

      .venue-info,
      .structure-info {
        display: flex;
        flex-direction: row;
        align-items: center;
        gap: 8px;
      }

      .venue-actions,
      .structure-header-actions {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        flex: 0 0 auto;
        gap: 4px;
        margin-left: auto;
      }

      .venue-actions button,
      .venue-actions .mat-mdc-icon-button {
        flex: 0 0 auto;
      }

      .structure-header-actions .header-action {
        white-space: nowrap;
      }

      .venue-entry,
      .building-entry,
      .floor-entry,
      .space-card {
        width: 100%;
        box-sizing: border-box;
      }

      .space-card {
        margin: 12px 0 0 12px;
        overflow: hidden;
        border: 1px solid var(--color-divider);
        border-radius: 14px;
        background: var(--color-surface);
        box-shadow: 0 2px 8px rgba(27, 55, 39, 0.06);
        transition:
          border-color 160ms ease,
          box-shadow 160ms ease,
          transform 160ms ease;
      }

      .space-card:hover {
        border-color: var(--color-selected-border);
        box-shadow: 0 5px 14px rgba(27, 55, 39, 0.1);
        transform: translateY(-1px);
      }

      .space-card > mat-card-content {
        padding: 16px 18px 10px;
      }

      .space-summary-row {
        display: flex;
        align-items: baseline;
        gap: 12px;
        padding-bottom: 12px;
        border-bottom: 1px solid var(--color-divider);
      }

      .space-summary-name {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
        color: var(--color-text);
        font-size: 15px;
      }

      .space-summary-meta {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-left: auto;
        white-space: nowrap;
      }

      .space-summary-meta span {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 5px 9px;
        border: 1px solid var(--color-divider);
        border-radius: 999px;
        background: var(--color-surface-subtle);
        color: var(--color-text-secondary);
        font-size: 12px;
        font-weight: 600;
      }

      .space-summary-meta mat-icon {
        width: 18px;
        height: 18px;
        font-size: 18px;
        color: var(--color-action);
      }

      .space-participants-section {
        padding-top: 12px;
      }

      .space-participants-heading {
        margin: 0 0 7px;
        color: var(--color-text-secondary);
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.08em;
        line-height: 1.4;
        text-transform: uppercase;
      }

      .space-participants {
        display: grid;
        gap: 6px;
        margin: 0;
        padding: 0;
        list-style: none;
      }

      .space-participant-row {
        display: flex;
        align-items: center;
        gap: 12px;
        min-width: 0;
        padding: 6px 10px;
        border: 1px solid var(--color-divider);
        border-radius: 9px;
        background: var(--color-surface-subtle);
      }

      .space-participant-row > span {
        min-width: 0;
        color: var(--color-text);
        font-size: 13px;
        overflow-wrap: anywhere;
      }

      .space-unassign-button {
        margin-left: auto;
        flex: 0 0 auto;
        border-radius: 8px;
        background: var(--color-danger-surface);
      }

      .space-card > mat-card-actions {
        gap: 8px;
        padding: 6px 14px 12px;
      }

      .space-card > mat-card-actions .action-icon-button {
        width: 38px;
        height: 38px;
        border: 1px solid var(--color-divider);
        border-radius: 10px;
        background: var(--color-surface-subtle);
        transition:
          background 160ms ease,
          border-color 160ms ease;
      }

      .space-card > mat-card-actions .edit-icon-action:hover {
        border-color: var(--color-selected-border);
        background: var(--color-selected);
      }

      .space-card > mat-card-actions .danger-icon:hover {
        border-color: var(--color-danger-border);
        background: var(--color-danger-surface);
      }

      .space-edit-form {
        padding: 4px 0 10px;
      }

      .location-form-actions {
        grid-column: 1 / -1;
        display: flex;
        justify-content: flex-end;
        gap: 8px;
        width: 100%;
        margin: 0;
        padding: 10px 0 0;
        border-top: 1px solid var(--color-divider);
        box-sizing: border-box;
      }

      .venue-entry > mat-card-actions,
      .building-entry > mat-card-actions,
      .floor-entry > mat-card-actions,
      .space-card > mat-card-actions {
        display: flex;
        justify-content: flex-end;
        align-items: center;
        width: 100%;
        margin: 0;
        padding: 8px 16px;
        box-sizing: border-box;
      }

      .danger-icon {
        color: var(--color-danger);
      }

      .board-account-list { display: grid; gap: 8px; }
      .board-account-list mat-list-item {
        height: auto;
        min-height: 56px;
        padding-block: 12px;
        background: var(--color-surface);
        border: 1px solid var(--color-divider);
        border-radius: 9px;
      }
      .board-account-row {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 180px), 1fr));
        gap: 6px 12px;
        white-space: normal;
        overflow-wrap: anywhere;
      }
      .board-members-heading { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
      .master-admin { display: grid; gap: 18px; }
      .master-whatsapp-card mat-card-title { display: flex; align-items: center; gap: 8px; }
      .master-whatsapp-card mat-card-content { padding-top: 16px; }
      .master-coordinator-details {
        display: grid;
        gap: 8px;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr));
        margin: 0 0 12px;
      }
      .master-coordinator-details p { margin: 0; overflow-wrap: anywhere; }
      .master-invoice { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
      .master-coordinator-controls { display: flex; align-items: end; flex-wrap: wrap; gap: 12px; margin: 16px 0; }
      .master-coordinator-controls button { display: inline-flex; align-items: center; gap: 7px; }
      .master-coordinator-controls button mat-icon { width: 18px; height: 18px; font-size: 18px; }
      .master-coordinator-controls label { min-width: 150px; }
      .master-credentials-panel { margin-top: 12px; padding-top: 16px; border-top: 1px solid var(--color-divider); }
      .master-credentials-panel form { display: grid; gap: 14px; max-width: 680px; }
      .master-invoice { padding: 10px 0; border-top: 1px solid var(--color-divider); }
      .master-logs { max-height: 420px; overflow: auto; }
      .master-logs table { width: 100%; border-collapse: collapse; }
      .master-logs th, .master-logs td { padding: 8px; text-align: left; border-bottom: 1px solid var(--color-divider); }

      .password-input-wrap { position: relative; display: block; width: 100%; }
      .password-input-wrap input { padding-right: 48px; }
      .password-visibility-toggle { position: absolute; top: 50%; right: 5px; transform: translateY(-50%); width: 38px; height: 38px; display: grid; place-items: center; padding: 0; border: 0; border-radius: 50%; background: transparent; color: var(--color-text-secondary); cursor: pointer; }
      .password-visibility-toggle:hover { background: var(--color-surface-hover); color: var(--color-action); }
      .password-visibility-toggle:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 1px; }

      @media (max-width: 900px) {
        .space-card {
          margin-left: 8px;
        }

        .space-summary-row {
          align-items: flex-start;
          flex-wrap: wrap;
        }

        .space-summary-meta {
          flex-wrap: wrap;
          margin-left: 0;
        }
      }

      @media (max-width: 640px) {
        .venue-header,
        .structure-header {
          flex-wrap: wrap;
          align-items: flex-start;
        }

        .venue-actions,
        .structure-header-actions {
          width: 100%;
          justify-content: flex-end;
        }

        .structure-header-actions .header-action {
          white-space: normal;
        }

        .space-card {
          margin-left: 0;
        }

        .space-card > mat-card-content {
          padding: 13px 12px 8px;
        }

        .space-summary-row {
          align-items: flex-start;
          flex-wrap: wrap;
          gap: 8px;
        }

        .space-summary-meta {
          width: 100%;
          flex-wrap: wrap;
          justify-content: flex-end;
        }

        .space-card > mat-card-actions {
          padding: 4px 12px 10px;
        }

        .space-participant-row {
          gap: 6px;
          padding: 5px 7px;
        }

        .space-unassign-button {
          padding-inline: 8px;
        }

      }
    `,
  ],
  template: `
    <ng-template #whatsappIcon>
      <svg class="whatsapp-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20 11.6a8 8 0 0 1-11.8 7L4 20l1.4-4A8 8 0 1 1 20 11.6Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" /><path d="M9 8.2c.2-.4.4-.4.7-.4h.4c.2 0 .3.1.4.4l.7 1.7c.1.2.1.4 0 .5l-.5.6c-.2.2-.2.4-.1.6.4.7 1 1.3 1.7 1.7.2.1.4.1.6-.1l.6-.6c.2-.2.4-.2.6-.1l1.6.8c.2.1.3.2.3.4 0 .3-.2 1.1-.7 1.4-.5.4-1.1.5-1.8.3-1.1-.3-2.3-1-3.4-2.1s-1.8-2.3-2.1-3.4c-.2-.7-.1-1.3.3-1.8.2-.3.5-.5.7-.6Z" fill="currentColor" /></svg>
    </ng-template>
    @if (rsvpCode !== null) {
      <app-event-invitation [code]="rsvpCode" [api]="api" [rsvp]="true" />
    } @else if (invitationCode !== null) {
      <app-event-invitation [code]="invitationCode" [api]="api" />
    } @else {
    <main
    class="shell"
    [class.auth-shell]="!token || forcePasswordChange"
    [class.app-shell]="token && !forcePasswordChange"
  >
    <header (keydown.escape)="mobileMenuOpen = false">
      <button
        *ngIf="token && !forcePasswordChange"
        type="button"
        class="mobile-menu-toggle"
        (click)="toggleMobileMenu()"
        [attr.aria-expanded]="mobileMenuOpen"
        aria-controls="primary-navigation"
        [attr.aria-label]="mobileMenuOpen ? 'Fechar menu' : 'Abrir menu'"
      >
        <span class="hamburger-icon" [class.is-open]="mobileMenuOpen" aria-hidden="true">
          <i></i><i></i><i></i>
        </span>
      </button>
      <div class="brand">
        <img
          class="brand-logo"
          src="/assets/logo-gestao-concursos.svg"
          alt=""
          width="44"
          height="44"
        />
        <div>
          <span class="h3"><strong>Gestão de Concursos</strong></span> <small>Operação e equipe</small>
        </div>
      </div>
      <div class="header-session-actions">
        <div class="session-user" *ngIf="user" [title]="user.name">
          <mat-icon aria-hidden="true">account_circle</mat-icon>
          <span>{{ user.name }}</span>
        </div>
        <button *ngIf="token" class="quiet" type="button" (click)="logout()">Sair</button>
        <app-theme-preference />
      </div>
    </header>
    <section class="login" *ngIf="!token">
      <div class="intro">
        <p class="eyebrow">PLATAFORMA DE OPERAÇÃO</p>
        <h1>Organize cada etapa do concurso.</h1>
        <p>
          Acesse eventos, escala de equipe, materiais e indicadores em um só
          lugar.
        </p>
        <p class="muted">
          Acesso reservado para coordenadores, assistentes da coordenação e master.
        </p>
      </div>
      <form (ngSubmit)="login()">
        <h2>Entrar</h2>
        <label
          >E-mail<input
            name="email"
            autocomplete="username"
            type="email"
            [(ngModel)]="email"
            required /></label
        ><label
          >Senha<span class="password-input-wrap"><input
            name="password"
            [type]="showLoginPassword ? 'text' : 'password'"
            [(ngModel)]="password"
            minlength="8"
            autocomplete="current-password"
            required /><button class="password-visibility-toggle" type="button" (click)="showLoginPassword = !showLoginPassword" [attr.aria-label]="showLoginPassword ? 'Ocultar senha' : 'Exibir senha'" [attr.title]="showLoginPassword ? 'Ocultar senha' : 'Exibir senha'"><mat-icon>{{ showLoginPassword ? 'visibility_off' : 'visibility' }}</mat-icon></button></span></label>
        <button class="primary">Acessar painel</button>
        <button class="text-button recovery-action" type="button" (click)="forgotPassword()">Esqueci minha senha</button>
        <p class="error" *ngIf="error" role="alert">{{ error }}</p>
      </form>
    </section>

    <section class="login" *ngIf="token && forcePasswordChange">
      <div class="intro">
        <p class="eyebrow">PRIMEIRO ACESSO</p>
        <h1>{{ user?.role === 'MASTER' ? 'Proteja o acesso master.' : 'Defina uma senha pessoal.' }}</h1>
        <p *ngIf="user?.role === 'MASTER'">Troque o e-mail inicial e crie uma senha forte de pelo menos 12 caracteres antes de acessar o sistema.</p>
        <p *ngIf="user?.role !== 'MASTER'">Defina uma senha pessoal para concluir o acesso.</p>
      </div>
      <form (ngSubmit)="user?.role === 'MASTER' ? completeMasterSetup() : changeTemporaryPassword()">
        <h2>{{ user?.role === 'MASTER' ? 'Novas credenciais' : 'Nova senha' }}</h2>
        <label *ngIf="user?.role === 'MASTER'">Novo e-mail de acesso<input name="masterLoginEmail" type="email" [(ngModel)]="masterLoginEmail" autocomplete="username" required /></label>
        <label
          >Senha (mínimo {{ user?.role === 'MASTER' ? 12 : 8 }} caracteres)<span class="password-input-wrap"><input
            name="newPassword"
            [type]="showNewPassword ? 'text' : 'password'"
            [(ngModel)]="newPassword"
            [minlength]="user?.role === 'MASTER' ? 12 : 8"
            autocomplete="new-password"
            required /><button class="password-visibility-toggle" type="button" (click)="showNewPassword = !showNewPassword" [attr.aria-label]="showNewPassword ? 'Ocultar senha' : 'Exibir senha'" [attr.title]="showNewPassword ? 'Ocultar senha' : 'Exibir senha'"><mat-icon>{{ showNewPassword ? 'visibility_off' : 'visibility' }}</mat-icon></button></span></label
        ><label
          >Confirme a senha<span class="password-input-wrap"><input
            name="confirmPassword"
            [type]="showConfirmPassword ? 'text' : 'password'"
            [(ngModel)]="confirmPassword"
            [minlength]="user?.role === 'MASTER' ? 12 : 8"
            autocomplete="new-password"
            required /><button class="password-visibility-toggle" type="button" (click)="showConfirmPassword = !showConfirmPassword" [attr.aria-label]="showConfirmPassword ? 'Ocultar senha' : 'Exibir senha'" [attr.title]="showConfirmPassword ? 'Ocultar senha' : 'Exibir senha'"><mat-icon>{{ showConfirmPassword ? 'visibility_off' : 'visibility' }}</mat-icon></button></span></label
        ><button class="primary save-action">{{ user?.role === 'MASTER' ? 'Salvar novo login e senha' : 'Salvar nova senha' }}</button>
        <p class="error" *ngIf="error" role="alert">{{ error }}</p>
      </form>
    </section>
    <div *ngIf="token && !forcePasswordChange" class="app-layout">
      <nav
        id="primary-navigation"
        class="side-nav"
        [class.mobile-open]="mobileMenuOpen"
        aria-label="Menu principal"
      >
        <span class="nav-caption">MENU</span>
        <ng-container *ngIf="user?.role === 'MASTER'">
          <button type="button" [class.active]="activeSection === 'admin'" [attr.aria-current]="activeSection === 'admin' ? 'page' : null" (click)="navigate('admin')">
            <mat-icon aria-hidden="true">admin_panel_settings</mat-icon> Painel master
          </button>
          <button type="button" [class.active]="activeSection === 'master-coordinators'" [attr.aria-current]="activeSection === 'master-coordinators' ? 'page' : null" (click)="navigate('master-coordinators')">
            <mat-icon aria-hidden="true">groups</mat-icon> Coordenadores
          </button>
          <button type="button" [class.active]="activeSection === 'master-board-members'" [attr.aria-current]="activeSection === 'master-board-members' ? 'page' : null" (click)="navigate('master-board-members')">
            <mat-icon aria-hidden="true">badge</mat-icon> Responsáveis da banca
          </button>
          <button type="button" [class.active]="activeSection === 'master-logs'" [attr.aria-current]="activeSection === 'master-logs' ? 'page' : null" (click)="navigate('master-logs')">
            <mat-icon aria-hidden="true">history</mat-icon> Logs do sistema
          </button>
        </ng-container>
        <button *ngIf="user?.role === 'RESPONSAVEL_BANCA'" type="button"
          class="active" aria-current="page" (click)="navigate('board-report')">
          <mat-icon aria-hidden="true">assessment</mat-icon> Relatório de presença
        </button>
        <button
          *ngIf="user?.role !== 'MASTER' && user?.role !== 'RESPONSAVEL_BANCA' && !coordinatorAccessRestricted"
          [class.active]="activeSection === 'dashboard'" [attr.aria-current]="activeSection === \'dashboard\' ? \'page\' : null"
          (click)="navigate('dashboard')"
        >
          <mat-icon aria-hidden="true">space_dashboard</mat-icon> Visão geral
        </button>
        <button
          *ngIf="user?.role !== 'RESPONSAVEL_BANCA'"
          [class.active]="activeSection === 'profile'" [attr.aria-current]="activeSection === \'profile\' ? \'page\' : null"
          (click)="navigate('profile')"
        ><mat-icon aria-hidden="true">person</mat-icon> Meu perfil
        </button>
        <button
          *ngIf="user?.role !== 'MASTER' && user?.role !== 'RESPONSAVEL_BANCA' && !coordinatorAccessRestricted"
          [class.active]="activeSection === 'events'" [attr.aria-current]="activeSection === \'events\' ? \'page\' : null"
          (click)="navigate('events')"
        >
          <mat-icon aria-hidden="true">event</mat-icon> Eventos
        </button>
        <button
          *ngIf="user?.role === 'COORDENADOR' && !coordinatorAccessRestricted"
          [class.active]="activeSection === 'participants'" [attr.aria-current]="activeSection === \'participants\' ? \'page\' : null"
          (click)="navigate('participants')"
        >
          <mat-icon aria-hidden="true">groups</mat-icon> Participantes
        </button>
        <button
          *ngIf="user?.role === 'COORDENADOR' && !coordinatorAccessRestricted"
          [class.active]="activeSection === 'functions'" [attr.aria-current]="activeSection === \'functions\' ? \'page\' : null"
          (click)="navigate('functions')"
        >
          <mat-icon aria-hidden="true">badge</mat-icon> Funções
        </button>
        <button
          *ngIf="user?.role === 'COORDENADOR' && !coordinatorAccessRestricted"
          [class.active]="activeSection === 'payments'" [attr.aria-current]="activeSection === \'payments\' ? \'page\' : null"
          (click)="navigate('payments')"
        >
          <mat-icon aria-hidden="true">payments</mat-icon> Pagamentos
        </button>
        <button
          *ngIf="canOpenOperations && !coordinatorAccessRestricted"
          [class.active]="activeSection === 'operations'" [attr.aria-current]="activeSection === \'operations\' ? \'page\' : null"
          (click)="navigate('operations')"
        >
          <mat-icon aria-hidden="true">local_shipping</mat-icon> Operação
        </button>
        <ng-container *ngIf="canOpenOperations && !coordinatorAccessRestricted">
          <span class="nav-caption crud-caption">CADASTROS DO EVENTO</span>
          <button class="crud-nav" *ngIf="user?.role === 'COORDENADOR'"
            [class.active]="activeSection === 'operations' && expandedPanels.notices"
            (click)="navigateToCrud('notices')">
            <mat-icon aria-hidden="true">campaign</mat-icon> Avisos
          </button>
          <button
            class="crud-nav"
            [class.active]="
              activeSection === 'operations' &&
              pendingCrudSection === 'mailbags'
            "
            (click)="navigateToCrud('mailbags')"
          >
            <mat-icon aria-hidden="true">markunread_mailbox</mat-icon> Malotes
          </button>
          <button
            class="crud-nav"
            [class.active]="
              activeSection === 'operations' &&
              pendingCrudSection === 'participants'
            "
            (click)="navigateToCrud('participants')"
          >
            <mat-icon aria-hidden="true">groups</mat-icon> Equipe
          </button>
          <button
            class="crud-nav"
            [class.active]="
              activeSection === 'operations' &&
              pendingCrudSection === 'structure'
            "
            (click)="navigateToCrud('structure')"
          >
            <mat-icon aria-hidden="true">account_tree</mat-icon> Mapa do local
          </button>
          <button
            class="crud-nav"
            [class.active]="
              activeSection === 'operations' &&
              pendingCrudSection === 'checklist'
            "
            (click)="navigateToCrud('checklist')"
          >
            <mat-icon aria-hidden="true">checklist</mat-icon> Checklist
          </button>
        </ng-container>
      </nav>

      <section class="content">
        <div class="welcome">
          <div>
            <p class="eyebrow">
              {{
                activeSection === "board-report" ? "BANCA ORGANIZADORA"
                  : activeSection === "dashboard"
                  ? "PAINEL DE CONTROLE"
                  : activeSection === "events"
                    ? "AGENDA"
                    : activeSection === "participants"
                      ? "CADASTRO PERMANENTE"
                      : activeSection === "functions"
                        ? "CONFIGURAÇÃO GERAL"
                    : activeSection === "profile"
                      ? (user?.role === "MASTER" ? "PERFIL MASTER" : "DADOS DA CONTA")
                  : activeSection === "payments"
                        ? "FINANCEIRO"
                        : (activeSection === "admin" || activeSection === "master-coordinators" || activeSection === "master-board-members" || activeSection === "master-logs")
                          ? "ADMINISTRAÇÃO DO SISTEMA"
                          : "GESTÃO OPERACIONAL"
              }}
            </p>
            <h1>
              <mat-icon
                *ngIf="activeSection === 'events'"
                class="event-heading-icon"
                aria-hidden="true"
                >event</mat-icon
              >
              <mat-icon
                *ngIf="activeSection === 'payments'"
                class="payment-heading-icon"
                aria-hidden="true"
                >payments</mat-icon
              >
              <mat-icon
                *ngIf="activeSection === 'functions'"
                class="operation-heading-icon"
                aria-hidden="true"
                >badge</mat-icon
              >
              <mat-icon
                *ngIf="activeSection === 'operations'"
                class="operation-heading-icon"
                aria-hidden="true"
                >local_shipping</mat-icon
              >
              <mat-icon
                *ngIf="activeSection === 'profile'"
                class="profile-heading-icon"
                aria-hidden="true"
                >person</mat-icon
              >
              {{
                activeSection === "board-report" ? "Relatório de presença"
                  : activeSection === "dashboard"
                  ? "Olá, " + user?.name
                  : activeSection === "events"
                    ? "Eventos"
                    : activeSection === "participants"
                      ? "Participantes"
                    : activeSection === "functions"
                      ? "Funções"
                    : activeSection === "profile"
                      ? "Meu perfil"
                      : activeSection === "payments"
                        ? "Pagamentos"
                        : activeSection === "admin"
                          ? "Painel master"
                          : activeSection === "master-coordinators"
                            ? "Coordenadores"
                            : activeSection === "master-board-members"
                              ? "Responsáveis da banca"
                              : activeSection === "master-logs"
                                ? "Logs do sistema"
                              : "Operação"
              }}
            </h1>
            <p>
              {{
                activeSection === "board-report" ? "Acompanhe os totais de candidatos presentes e ausentes nos seus eventos."
                  : activeSection === "dashboard"
                  ? "Resumo e próximos eventos."
                  : activeSection === "events"
                    ? "Consulte e gerencie os concursos cadastrados."
                    : activeSection === "participants"
                      ? "Consulte o cadastro geral e gerencie sua lista de participantes."
                    : activeSection === "functions"
                      ? "Cadastre funções uma vez e defina o valor de cada uma separadamente em cada evento."
                    : activeSection === "profile"
                      ? (user?.role === "MASTER" ? "Atualize seu nome e suas credenciais de acesso." : "Atualize seus dados e sua chave Pix.")
                      : activeSection === "payments"
                        ? "Acompanhe valores previstos e pagamentos por evento."
                        : activeSection === "admin"
                          ? "Configure o número de envio de senhas provisórias pelo WhatsApp."
                          : activeSection === "master-coordinators"
                            ? "Gerencie os cadastros, acessos e cobranças dos coordenadores."
                            : activeSection === "master-board-members"
                              ? "Cadastre as contas que os coordenadores poderão vincular aos eventos."
                              : activeSection === "master-logs"
                                ? "Consulte os registros de auditoria do sistema."
                              : "Escolha um evento para acompanhar espaços, equipes, malotes, e checklist."
              }}
            </p>
          </div>
          <button
            mat-icon-button
            class="action-icon-button add-icon-action"
            *ngIf="user?.role === 'COORDENADOR' && activeSection === 'events'"
            (click)="beginCreateEvent()"
            aria-label="Criar novo evento"
            matTooltip="Criar novo evento"
            matTooltipPosition="above"
          >
            <mat-icon>event</mat-icon>
          </button>
          <button
            mat-icon-button
            class="action-icon-button add-icon-action"
            *ngIf="user?.role === 'COORDENADOR' && activeSection === 'participants'"
            (click)="addRosterParticipant()"
            aria-label="Adicionar participante à lista"
            matTooltip="Adicionar participante à lista"
            matTooltipPosition="above"
          >
            <mat-icon>person_add</mat-icon>
          </button>
          <button
            mat-icon-button
            class="action-icon-button add-icon-action"
            type="button"
            *ngIf="user?.role === 'MASTER' && activeSection === 'master-coordinators'"
            (click)="createCoordinator()"
            aria-label="Cadastrar coordenador"
            matTooltip="Cadastrar coordenador"
            matTooltipPosition="above"
          >
            <mat-icon aria-hidden="true">person_add</mat-icon>
          </button>
          <button mat-icon-button type="button" class="action-icon-button add-icon-action"
            *ngIf="user?.role === 'MASTER' && activeSection === 'master-board-members'"
            (click)="createMasterBoardMember()" aria-label="Cadastrar responsável da banca"
            matTooltip="Cadastrar responsável da banca" matTooltipPosition="above">
            <mat-icon aria-hidden="true">person_add</mat-icon>
          </button>
        </div>

        <section class="event-list" *ngIf="activeSection === 'board-report' && user?.role === 'RESPONSAVEL_BANCA'" aria-label="Relatório por evento">
          <p *ngIf="loadingBoardReports" class="loading-status" role="status">
            <mat-spinner diameter="20" aria-hidden="true" /> Carregando relatório…
          </p>
          <p *ngIf="boardReportsLoadError" class="error" role="alert">Não foi possível carregar o relatório de presença.</p>
          <p *ngIf="!loadingBoardReports && !boardReportsLoadError && !boardReports.length" class="empty">Nenhum evento vinculado à sua conta.</p>
          @for (report of boardReports; track report.id) {
            <mat-expansion-panel class="event-panel">
              <mat-expansion-panel-header>
                <mat-panel-title class="event-panel-title">
                  <mat-icon aria-hidden="true">event</mat-icon>{{ report.name }}
                </mat-panel-title>
              </mat-expansion-panel-header>
              <dl class="event-details-summary">
                <div><dt>Banca organizadora</dt><dd>{{ report.organizer || "Não informada" }}</dd></div>
                <div><dt>Data da prova</dt><dd>{{ report.date ? (report.date | date:"dd/MM/yyyy":"+0000") : "A definir" }}</dd></div>
              </dl>
              <div class="stats">
                <article><span class="stats-label">Candidatos presentes</span><b>{{ report.present }}</b></article>
                <article><span class="stats-label">Candidatos ausentes</span><b>{{ report.absent }}</b></article>
              </div>
            </mat-expansion-panel>
          }
        </section>

        <div
          *ngIf="activeSection === 'dashboard' && user?.role === 'COORDENADOR'"
          class="stats"
        >
          <article>
            <span class="stats-label"><mat-icon aria-hidden="true">event</mat-icon>Eventos cadastrados</span><b>{{ events.length }}</b>
          </article>
          <article>
            <span class="stats-label"><mat-icon aria-hidden="true">schedule</mat-icon>Próximos eventos</span><b>{{ upcomingEvents.length }}</b>
          </article>
          <article>
            <span class="stats-label"><mat-icon aria-hidden="true">event_available</mat-icon>Eventos realizados</span><b>{{ completedEvents.length }}</b>
          </article>
          <article>
            <span class="stats-label"><mat-icon aria-hidden="true">event_busy</mat-icon>Data a definir</span><b>{{ eventsWithoutDate.length }}</b>
          </article>
        </div>
        <div
          *ngIf="activeSection === 'dashboard' && user?.role === 'PARTICIPANTE'"
          class="stats"
        >
          <article>
            <span>Concursos realizados</span
            ><b>{{ personal?.realizados || 0 }}</b>
          </article>
          <article>
          <span class="stats-label"><mat-icon aria-hidden="true">event_available</mat-icon>Eventos futuros</span><b>{{ personal?.futuros || 0 }}</b>
          </article>
          <article>
            <span>Faltas</span><b>{{ personal?.faltas || 0 }}</b>
          </article>
        </div>
        <section
          class="entry-form pix-onboarding"
          *ngIf="activeSection === 'dashboard' && showPixOnboarding && profile"
        >
          <h2>Cadastre sua chave Pix (opcional)</h2>
          <p>
            Ela poderá ser consultada pelo coordenador para organizar
            pagamentos. Você pode fazer isso agora ou depois no seu perfil.
          </p>
          <div class="form-grid">
            <label
              >Tipo de chave<select
                name="onboardingPixType"
                [(ngModel)]="profileDraft.pixKeyType"
              >
                <option value="">Selecione</option>
                <option value="CPF">CPF</option>
                <option value="CNPJ">CNPJ</option>
                <option value="EMAIL">E-mail</option>
                <option value="TELEFONE">Telefone</option>
                <option value="ALEATORIA">Aleatória</option>
              </select></label
            ><label
              >Chave Pix<input
                name="onboardingPixKey"
                [(ngModel)]="profileDraft.pixKey"
            /></label>
          </div>
          <button class="primary save-action" (click)="saveProfile(true)">
            Salvar chave
          </button>
          <button class="quiet" (click)="showPixOnboarding = false">
            Agora não
          </button>
        </section>
        <section
          *ngIf="
            activeSection === 'dashboard' &&
            user?.role === 'COORDENADOR' &&
            coordinatorAbsences.length
          "
          class="absence-panel"
        >
          <div class="section-title"><h2>Faltas registradas</h2></div>
          <article *ngFor="let a of coordinatorAbsences">
            <b>{{ a.event }}</b> ·
            {{ a.date ? (a.date | date: "dd/MM/yyyy" : "+0000") : "Data a definir" }} ·
            {{ a.participant
            }}<small *ngFor="let d of a.assignments">
              — {{ d.function }} · {{ d.space }}</small
            >
          </article>
        </section>
        <div *ngIf="loadingEvents" class="empty loading-status" role="status">
            <mat-spinner diameter="20" aria-hidden="true"></mat-spinner>
            Carregando eventos…
          </div>
        <div *ngIf="eventLoadError" class="empty roster-search-empty">
          <span class="error" role="alert">Não foi possível carregar os eventos.</span>
          <button type="button" class="secondary-action" (click)="load()">Tentar novamente</button>
        </div>

        <div
          *ngIf="
            activeSection === 'dashboard' &&
            !loadingEvents && !eventLoadError &&
            user?.role === 'COORDENADOR'
          "
        >
          <div class="section-title">
            <div>
              <p class="eyebrow">AGENDA</p>
              <h2><mat-icon class="event-heading-icon" aria-hidden="true">event</mat-icon>Próximos eventos</h2>
            </div>
            <button class="text-button" (click)="navigate('events')">
              Ver todos →
            </button>
          </div>
          <div class="event-grid agenda-event-grid">
            <article
              class="event dashboard-event"
              *ngFor="let e of upcomingEvents.slice(0, 4)"
            >
              <div class="event-head">
                <mat-icon class="event-icon" aria-hidden="true">event</mat-icon
                ><span class="date">{{
                  e.date ? (e.date | date: "dd/MM/yyyy" : "+0000") : "Data a definir"
                }}</span>
              </div>
              <h3>{{ e.name }}</h3>
              <p>{{ e.organizer || "Banca organizadora não informada" }}</p>
              <button class="primary" (click)="openEvent(e)">
                Ver operação
              </button>
            </article>
            <div *ngIf="!events.length" class="empty">
              Nenhum evento cadastrado.
            </div>
            <div *ngIf="events.length && !upcomingEvents.length" class="empty">
              Não há eventos futuros. Consulte a agenda completa.
            </div>
          </div>
        </div>
        <div
          *ngIf="
            activeSection === 'dashboard' &&
            !loadingEvents && !eventLoadError &&
            user?.role === 'PARTICIPANTE'
          "
        >
          <div class="section-title">
            <div>
              <p class="eyebrow">SEUS EVENTOS</p>
              <h2>Minhas participações</h2>
            </div>
          </div>
          <div class="participation-list">
            <article
              class="participation-card"
              *ngFor="let e of personalEvents"
            >
              <div class="participation-head">
                <div>
                  <h3>{{ e.name }}</h3>
                  <span>{{
                    e.date ? (e.date | date: "dd/MM/yyyy" : "+0000") : "Data a definir"
                  }}</span>
                </div>
                <b
                  class="attendance-status"
                  [class.good]="e.attendance === 'PRESENTE'"
                  >{{
                    e.attendance === "PRESENTE"
                      ? "Presente"
                      : e.attendance === "FALTOU"
                        ? "Faltou"
                        : "Não registrado"
                  }}</b
                >
              </div>
              <div
                class="participation-assignment"
                *ngFor="let a of e.assignments"
              >
                <span class="hierarchy-name"
                  >{{ a.space.venue }} · {{ a.space.building }} ·
                  {{ a.space.floor }} · {{ a.space.name }}</span
                ><small
                  >{{ a.function
                  }}<ng-container *ngIf="a.arrivalTime">
                    · Chegada {{ formatBrazilianTime(a.arrivalTime) }}</ng-container
                  ></small
                >
              </div>
            </article>
            <div *ngIf="!personal?.events?.length" class="empty">
              Você ainda não foi escalado em eventos.
            </div>
          </div>
        </div>

        <section
          class="detail"
          *ngIf="activeSection === 'participants' && user?.role === 'COORDENADOR'"
        >
          <mat-expansion-panel
            class="event-panel registration-request-panel"
            [expanded]="registrationRequestsPanelExpanded"
            (expandedChange)="registrationRequestsPanelExpanded = $event"
          >
            <mat-expansion-panel-header>
              <mat-panel-title class="event-panel-title">
                <mat-icon aria-hidden="true">how_to_reg</mat-icon>
                Solicitações de cadastro
              </mat-panel-title>
              <mat-panel-description>
                {{ pendingRegistrationRequestCount }} pendentes
              </mat-panel-description>
            </mat-expansion-panel-header>
            <p *ngIf="loadingRegistrationRequests" role="status" class="loading-status">
            <mat-spinner diameter="20" aria-hidden="true"></mat-spinner>
            Carregando solicitações…
          </p>
          <p *ngIf="registrationLoadError" class="error" role="alert">Não foi possível carregar as solicitações de cadastro.</p>
            <div class="registration-request-list">
              <article
                class="registration-request-card"
                *ngFor="let request of registrationRequests"
              >
                <div class="registration-request-copy">
                  <strong>{{ request.name }}</strong>
                  <span>{{ request.email }}</span>
                  <small>
                    CPF {{ formatBrazilianCpf(request.cpf) }} · WhatsApp
                    {{ request.phone ? formatBrazilianPhone(request.phone) : "não informado" }}
                  </small>
                  <small *ngIf="request.status === 'APPROVED'">
                    Cadastro aprovado; houve falha ao enviar as credenciais.
                  </small>
                  <small
                    class="registration-request-warning"
                    *ngIf="request.coordinatorNotificationError"
                  >
                    O aviso por e-mail falhou; a solicitação continua disponível.
                  </small>
                </div>
                <div class="participant-actions">
                  <ng-container *ngIf="request.status === 'PENDING'">
                    <button
                      mat-icon-button
                      type="button"
                      class="action-icon-button add-icon-action"
                      [attr.aria-label]="'Aprovar cadastro de ' + request.name"
                      matTooltip="Aprovar cadastro"
                      (click)="approveParticipantRegistration(request)"
                    >
                      <mat-icon>check_circle</mat-icon>
                    </button>
                    <button
                      mat-icon-button
                      type="button"
                      class="action-icon-button danger-icon"
                      [attr.aria-label]="'Rejeitar cadastro de ' + request.name"
                      matTooltip="Rejeitar cadastro"
                      (click)="rejectParticipantRegistration(request)"
                    >
                      <mat-icon>close</mat-icon>
                    </button>
                    <button
                      mat-icon-button
                      type="button"
                      class="action-icon-button edit-icon-action"
                      *ngIf="request.coordinatorNotificationError"
                      [attr.aria-label]="'Reenviar aviso sobre ' + request.name"
                      matTooltip="Reenviar aviso ao coordenador"
                      (click)="retryRegistrationNotification(request)"
                    >
                      <mat-icon>forward_to_inbox</mat-icon>
                    </button>
                  </ng-container>
                </div>
              </article>
            </div>
            <p
              *ngIf="!loadingRegistrationRequests && !registrationLoadError && !registrationRequests.length"
              class="muted"
            >
              Nenhuma solicitação pendente.
            </p>
          </mat-expansion-panel>
          <label class="participant-roster-search">
            Pesquisar participantes
            <input
              name="participantRosterSearch"
              type="search"
              [(ngModel)]="participantRosterSearch"
              placeholder="Nome ou dados do seu cadastro"
            />
          </label>
          <p *ngIf="loadingParticipantRoster" role="status" class="loading-status">
            <mat-spinner diameter="20" aria-hidden="true"></mat-spinner>
            Carregando participantes…
          </p>
          <p *ngIf="rosterLoadError" class="error" role="alert">Não foi possível carregar sua lista de participantes.</p>
          <ng-template #contestHistoryRow let-contest>
            <strong>{{ contest.name }}</strong>
            <div class="participant-event-meta">
              <span><b>Coordenador:</b> {{ contest.coordinator?.name || "Não informado" }}</span>
              <span class="participant-event-date">
                <mat-icon aria-hidden="true">calendar_today</mat-icon>
                <span class="cdk-visually-hidden">Data do concurso</span>
                <time *ngIf="contest.date; else noContestDate" [attr.datetime]="contest.date.slice(0, 10)">
                  {{ contest.date | date: "dd/MM/yyyy" : "+0000" }}
                </time>
                <ng-template #noContestDate>Data a definir</ng-template>
              </span>
            </div>
          </ng-template>
          <ng-template #rosterParticipantSummary let-count let-worked="worked">
            <span class="roster-contest-count">{{ count }} {{ count === 1 ? "concurso" : "concursos" }}</span>
            <span class="roster-worked-label" [class.roster-worked-positive]="worked">
              {{ worked ? "Já trabalhou com você" : "Ainda não trabalhou com você" }}
            </span>
          </ng-template>
          <h3>Minha lista de participantes</h3>
          <div class="participant-list participant-expansion-list">
            <mat-expansion-panel
              class="participant-entry roster-participant-entry"
              *ngFor="let participant of filteredParticipantRoster"
              [expanded]="rosterPanelExpanded[participant.id] || editingRosterParticipantId === participant.id"
              (expandedChange)="rosterPanelExpanded[participant.id] = $event"
            >
              <mat-expansion-panel-header class="participant-panel-header">
                <mat-panel-title class="participant-panel-title">
                  <mat-icon aria-hidden="true">account_circle</mat-icon>
                  {{ participant.name }}
                </mat-panel-title>
                <mat-panel-description class="roster-participant-summary">
                  <ng-container *ngTemplateOutlet="rosterParticipantSummary; context: { $implicit: participant.participations?.length || 0, worked: participant.workedWithCoordinator }" />
                </mat-panel-description>

              </mat-expansion-panel-header>
              <div class="participant-header-actions panel-content-actions">
                  <button
                    mat-icon-button
                    type="button"
                    class="action-icon-button edit-icon-action"
                    [attr.aria-label]="'Editar ' + participant.name"
                    matTooltip="Editar cadastro"
                    (click)="editRosterParticipant(participant)"
                  >
                    <mat-icon>edit</mat-icon>
                  </button>
                  <button
                    mat-icon-button
                    type="button"
                    class="action-icon-button danger-icon"
                    [attr.aria-label]="'Remover ' + participant.name + ' da lista'"
                    matTooltip="Remover da lista"
                    (click)="removeRosterParticipant(participant)"
                  >
                    <mat-icon>delete</mat-icon>
                  </button>
                </div>
              <form
                class="participant-edit-form"
                *ngIf="editingRosterParticipantId === participant.id"
                (ngSubmit)="saveRosterParticipant(participant)"
              >
                <label
                  >Nome<input
                    name="edit-roster-participant-name-{{ participant.id }}"
                    [(ngModel)]="editingRosterParticipantName"
                    required
                /></label>
                <label
                  >CPF<input
                    name="edit-roster-participant-cpf-{{ participant.id }}"
                    type="text"
                    inputmode="numeric"
                    maxlength="14"
                    placeholder="000.000.000-00"
                    [ngModel]="formatBrazilianCpf(editingRosterParticipantCpf)"
                    (ngModelChange)="editingRosterParticipantCpf = cpfDigits($event)"
                /></label>
                <label
                  >E-mail<input
                    name="edit-roster-participant-email-{{ participant.id }}"
                    type="email"
                    [(ngModel)]="editingRosterParticipantEmail"
                    required
                /></label>
                <label
                  >WhatsApp<input
                    name="edit-roster-participant-phone-{{ participant.id }}"
                    type="tel"
                    [(ngModel)]="editingRosterParticipantPhone"
                /></label>
                <label
                  >Tipo de chave Pix<select
                    name="edit-roster-participant-pix-type-{{ participant.id }}"
                    [(ngModel)]="editingRosterParticipantPixKeyType"
                  >
                    <option value="">Sem chave Pix</option>
                    <option value="CPF">CPF</option>
                    <option value="CNPJ">CNPJ</option>
                    <option value="EMAIL">E-mail</option>
                    <option value="TELEFONE">Telefone</option>
                    <option value="ALEATORIA">Aleatória</option>
                  </select></label
                >
                <label
                  >Chave Pix<input
                    name="edit-roster-participant-pix-key-{{ participant.id }}"
                    [(ngModel)]="editingRosterParticipantPixKey"
                /></label>
                <mat-card-actions class="participant-edit-actions" align="end">
                  <button
                    class="quiet cancel-action"
                    type="button"
                    (click)="cancelEditRosterParticipant()"
                  >
                    Cancelar
                  </button>
                  <button class="primary save-action" type="submit">Salvar</button>
                </mat-card-actions>
              </form>
              <div class="participant-body" *ngIf="editingRosterParticipantId !== participant.id">
                <h3>Dados de cadastro</h3>
                <div class="participant-info-grid">
                  <div class="participant-info-item">
                    <span><mat-icon aria-hidden="true">badge</mat-icon>CPF</span>
                    <strong>{{ participant.cpf ? formatBrazilianCpf(participant.cpf) : "Não informado" }}</strong>
                  </div>
                  <div class="participant-info-item">
                    <span><mat-icon aria-hidden="true">mail</mat-icon>E-mail</span>
                    <strong>{{ participant.email || "Não informado" }}</strong>
                  </div>
                  <div class="participant-info-item">
                    <span><ng-container *ngTemplateOutlet="whatsappIcon" />WhatsApp</span>
                    <strong>{{ participant.phone ? formatBrazilianPhone(participant.phone) : "Não informado" }}</strong>
                  </div>
                  <div class="participant-info-item">
                    <span><mat-icon aria-hidden="true">vpn_key</mat-icon>Chave Pix</span>
                    <strong>{{ participantPixDisplay(participant) }}</strong>
                  </div>
                </div>
                <h3>Concursos</h3>
                <ul class="participant-list participant-event-list">
                  <li class="participant-event-row" *ngFor="let participation of participant.participations">
                    <ng-container *ngTemplateOutlet="contestHistoryRow; context: { $implicit: participation.event }" />
                  </li>
                </ul>
                <p
                  *ngIf="!participant.participations?.length"
                  class="muted"
                >
                  Ainda não participou de concursos vinculados a esta coordenação.
                </p>
              </div>
            </mat-expansion-panel>
          </div>
          <p *ngIf="!loadingParticipantRoster && !rosterLoadError && !participantRoster.length" class="empty">
            Sua lista está vazia. Adicione participantes para poder alocá-los nos eventos.
          </p>
          <h3>Participantes de outras coordenações</h3>
          <p *ngIf="loadingParticipantDirectory" role="status" class="loading-status">
            <mat-spinner diameter="20" aria-hidden="true" />
            Carregando catálogo…
          </p>
          <p *ngIf="directoryLoadError" class="error" role="alert">Não foi possível carregar o catálogo de participantes.</p>
          <div class="participant-list participant-expansion-list">
            <mat-expansion-panel class="participant-entry roster-participant-entry" *ngFor="let participant of filteredExternalParticipants">
              <mat-expansion-panel-header class="participant-panel-header">
                <mat-panel-title class="participant-panel-title">{{ participant.name }}</mat-panel-title>
                <mat-panel-description class="roster-participant-summary">
                  <ng-container *ngTemplateOutlet="rosterParticipantSummary; context: { $implicit: participant.contests.length, worked: participant.workedWithCoordinator }" />
                </mat-panel-description>
              </mat-expansion-panel-header>
              <h3>Concursos realizados</h3>
              <ul class="participant-list participant-event-list" *ngIf="participant.contests.length; else noContests">
                <li class="participant-event-row" *ngFor="let contest of participant.contests">
                  <ng-container *ngTemplateOutlet="contestHistoryRow; context: { $implicit: contest }" />
                </li>
              </ul>
              <ng-template #noContests><p class="muted">Nenhum concurso realizado registrado.</p></ng-template>
            </mat-expansion-panel>
          </div>
          <div
            *ngIf="!loadingParticipantRoster && !loadingParticipantDirectory && !rosterLoadError && !directoryLoadError && participantRosterSearch.trim() && !filteredParticipantRoster.length && !filteredExternalParticipants.length"
            class="empty roster-search-empty"
          >
            <span role="status">Nenhum participante corresponde à pesquisa.</span>
            <button type="button" class="secondary-action" (click)="participantRosterSearch = ''">
              Limpar pesquisa
            </button>
          </div>
          <p *ngIf="!loadingParticipantDirectory && !directoryLoadError && !externalParticipants.length && !participantRosterSearch.trim()" class="empty">
            Nenhum participante de outra coordenação no catálogo.
          </p>
        </section>

        <section
          class="detail"
          *ngIf="activeSection === 'functions' && user?.role === 'COORDENADOR'"
        >
          <form
            class="form-grid compact-form"
            (ngSubmit)="createCoordinatorFunction()"
          >
            <label
              >Nome da função<input
                name="newCoordinatorFunctionName"
                [(ngModel)]="newCoordinatorFunctionName"
                placeholder="Ex.: Fiscal de sala"
                required
            /></label>
            <label
              >Tipo de ambiente ou escopo<select
                name="newCoordinatorFunctionSpaceType"
                [(ngModel)]="newCoordinatorFunctionSpaceType"
                required
              >
                <option value="SALA">Sala</option>
                <option value="BANHEIRO">Banheiro</option>
                <option value="CORREDOR">Corredor</option>
                <option value="SALA_COORDENACAO">Sala de coordenação</option>
                <option value="ANDAR">Andar (escopo de atuação)</option>
              </select></label
            >
            <button class="primary save-action" type="submit">
              Adicionar função
            </button>
          </form>
          <p *ngIf="loadingCoordinatorFunctions" role="status" class="loading-status">
            <mat-spinner diameter="20" aria-hidden="true"></mat-spinner>
            Carregando funções…
          </p>
          <p *ngIf="functionsLoadError" class="error" role="alert">Não foi possível carregar o catálogo de funções.</p>
          <mat-list class="function-catalog-list" aria-label="Catálogo de funções">
            <mat-list-item *ngFor="let fn of sortedCoordinatorFunctions">
              <div class="function-catalog-item">
                <div class="function-catalog-info">
                  <strong class="function-catalog-name">
                    <mat-icon aria-hidden="true">badge</mat-icon>
                    {{ fn.name }}
                  </strong>
                  <span>
                    {{ spaceTypeLabel(fn.spaceType) }}
                    <ng-container *ngIf="!fn.active"> · Inativa</ng-container>
                  </span>
                </div>
                <div class="participant-header-actions">
                  <button
                    mat-icon-button
                    type="button"
                    class="action-icon-button edit-icon-action"
                    [attr.aria-label]="'Editar função ' + fn.name"
                    matTooltip="Editar"
                    (click)="editCoordinatorFunction(fn)"
                  >
                    <mat-icon>edit</mat-icon>
                  </button>
                  <button
                    mat-icon-button
                    type="button"
                    class="action-icon-button"
                    [class.danger-icon]="fn.active"
                    [class.assistant-icon-action]="!fn.active"
                    [attr.aria-label]="(fn.active ? 'Desativar ' : 'Reativar ') + fn.name"
                    [matTooltip]="fn.active ? 'Desativar função' : 'Reativar função'"
                    (click)="toggleCoordinatorFunction(fn)"
                  >
                    <mat-icon>{{ fn.active ? "block" : "check_circle" }}</mat-icon>
                  </button>
                </div>
              </div>
            </mat-list-item>
          </mat-list>
          <p
            *ngIf="!loadingCoordinatorFunctions && !functionsLoadError && !coordinatorFunctions.length"
            class="empty"
          >
            Nenhuma função cadastrada. Adicione nomes para reutilizá-los nos eventos.
          </p>
        </section>

        <section
          class="detail profile-panel"
          *ngIf="activeSection === 'profile' && profile"
        >
          <form class="profile-form" *ngIf="user?.role !== 'MASTER'" (ngSubmit)="saveProfile()">
            <section class="profile-form-section">
              <h3><mat-icon aria-hidden="true">person</mat-icon>Dados pessoais</h3>
              <div class="form-grid">
                <label><span class="profile-field-label"><mat-icon aria-hidden="true">person</mat-icon>Nome completo</span><input name="profileName" [(ngModel)]="profileDraft.name" required /></label>
                <label><span class="profile-field-label"><mat-icon aria-hidden="true">mail</mat-icon>E-mail cadastrado<mat-icon class="profile-field-help" matTooltip="Para alterar o e-mail, é necessário confirmar o novo endereço." matTooltipPosition="above" aria-label="Informações sobre alteração do e-mail" tabindex="0">info_outline</mat-icon></span><input [value]="profile.email" disabled /></label>
                <label><span class="profile-field-label"><ng-container *ngTemplateOutlet="whatsappIcon" />WhatsApp</span><input name="profilePhone" type="tel" inputmode="numeric" autocomplete="tel" maxlength="14" placeholder="(21)980776365" [ngModel]="formatBrazilianPhone(profileDraft.phone)" (ngModelChange)="profileDraft.phone = phoneDigits($event)" /></label>
              </div>
              <p class="muted profile-role">Perfil: {{ profile.role }}</p>
            </section>
            <section class="profile-form-section">
              <h3><mat-icon aria-hidden="true">payments</mat-icon>Dados para pagamento</h3>
              <div class="form-grid">
                <label><span class="profile-field-label"><mat-icon aria-hidden="true">vpn_key</mat-icon>Tipo de chave Pix</span><select name="profilePixType" [(ngModel)]="profileDraft.pixKeyType">
                  <option value="">Sem chave Pix</option>
                  <option value="CPF">CPF</option>
                  <option value="CNPJ">CNPJ</option>
                  <option value="EMAIL">E-mail</option>
                  <option value="TELEFONE">Telefone</option>
                  <option value="ALEATORIA">Aleatória</option>
                </select></label>
                <div class="profile-pix-key-field">
                  <label><span class="profile-field-label"><mat-icon aria-hidden="true">vpn_key</mat-icon>Chave Pix</span><input name="profilePixKey" [(ngModel)]="profileDraft.pixKey" /></label>
                  <button
                    mat-icon-button
                    class="action-icon-button copy-icon-action"
                    type="button"
                    *ngIf="profile.pixKey"
                    aria-label="Copiar chave Pix"
                    matTooltip="Copiar chave Pix"
                    matTooltipPosition="above"
                    (click)="copyPix()"
                  >
                    <mat-icon aria-hidden="true">content_copy</mat-icon>
                  </button>
                </div>
              </div>
            </section>
            <mat-card-actions align="end" class="profile-actions">
              <button mat-button class="primary save-action" type="submit">Salvar</button>
            </mat-card-actions>
          </form>
          <mat-expansion-panel *ngIf="user?.role === 'COORDENADOR'" class="event-panel">
            <mat-expansion-panel-header>
              <mat-panel-title class="event-panel-title"><mat-icon aria-hidden="true">chat</mat-icon>WhatsApp</mat-panel-title>
            </mat-expansion-panel-header>
            <ng-template matExpansionPanelContent>
              <app-whatsapp-settings [api]="api" [token]="token" />
            </ng-template>
          </mat-expansion-panel>
          <form
            class="profile-form"
            *ngIf="user?.role === 'COORDENADOR'"
            (ngSubmit)="saveParticipantRegistrationLinks()"
          >
            <section class="profile-form-section">
              <h3><mat-icon aria-hidden="true">link</mat-icon>Solicitações de cadastro pelo Google Forms</h3>
              <p class="muted">Conecte sua conta Google uma vez para importar automaticamente as respostas e receber solicitações de cadastro para aprovação.</p>
              <p *ngIf="!profile?.googleFormsOAuthAvailable" class="registration-setup-warning">
                A conexão Google ainda não está configurada pelo administrador. É necessário publicar a API em HTTPS e configurar as credenciais OAuth e o endereço público.
              </p>
              <p *ngIf="profile?.googleFormsSyncError" class="error" role="alert">
                Falha na sincronização do Google Forms: {{ profile.googleFormsSyncError }}
              </p>
              <p *ngIf="profile?.googleFormsConnected && !profile?.googleFormsSyncError" class="muted" role="status">
                Conta Google conectada. Última sincronização: {{ profile.participantGoogleLastSyncAt ? (profile.participantGoogleLastSyncAt | date:"dd/MM/yyyy 'às' HH'h'mm") : 'aguardando' }}.
              </p>
              <div class="registration-setup-actions">
                <button
                  mat-button
                  class="primary save-action"
                  type="button"
                  [disabled]="!profile?.googleFormsOAuthAvailable || googleFormsConnecting"
                  (click)="connectGoogleForms()"
                >
                  <mat-icon aria-hidden="true">account_circle</mat-icon>
                  {{ googleFormsConnecting ? 'Conectando...' : (profile?.googleFormsConnected ? 'Reconectar conta Google' : 'Conectar conta Google') }}
                </button>
              </div>
              <mat-expansion-panel class="registration-setup-guide">
                <mat-expansion-panel-header>
                  <mat-panel-title>
                    <mat-icon aria-hidden="true">help_outline</mat-icon>
                    Preparar a integração automática
                  </mat-panel-title>
                </mat-expansion-panel-header>
                <div class="registration-guide-content">
                  <p><strong>Antes de começar:</strong> o administrador deve habilitar a Google Forms API, configurar um cliente OAuth e publicar a API do sistema em HTTPS. Endereços como <code>localhost</code> não funcionam para a autorização do Google.</p>
                  <ol>
                    <li>
                      <strong>Prepare e salve os links</strong>
                      <span>Informe abaixo o link público do formulário, o link da planilha de respostas e o link de edição. O formulário deve conter perguntas com os títulos exatos: Nome completo, E-mail, CPF e WhatsApp. Tipo de chave e Chave PIX são opcionais.</span>
                    </li>
                    <li>
                      <strong>Conecte sua conta Google</strong>
                      <span>Clique em Conectar conta Google e autorize o acesso de leitura ao formulário e às respostas. A conta autorizada precisa ter acesso de edição ao formulário.</span>
                    </li>
                    <li>
                      <strong>Acompanhe as solicitações</strong>
                      <span>As respostas são verificadas automaticamente. O coordenador recebe um aviso e decide se aprova ou rejeita o cadastro; a conta e as credenciais só são enviadas após a aprovação.</span>
                    </li>
                  </ol>
                  <p class="muted registration-guide-note">Ao reconectar, o sistema retoma a sincronização do formulário. Se houver erro, ele será exibido aqui para orientar a correção.</p>
                </div>
              </mat-expansion-panel>
              <div class="form-grid">
                <label>
                  <span class="profile-field-label"><mat-icon aria-hidden="true">description</mat-icon>Link do formulário para participantes</span>
                  <input name="participantRegistrationFormUrl" type="url" [(ngModel)]="profileDraft.participantRegistrationFormUrl" placeholder="https://docs.google.com/forms/..." required />
                  <a *ngIf="profileDraft.participantRegistrationFormUrl" [href]="profileDraft.participantRegistrationFormUrl" target="_blank" rel="noopener noreferrer">Abrir formulário</a>
                </label>
                <label>
                  <span class="profile-field-label"><mat-icon aria-hidden="true">table_view</mat-icon>Link da planilha de respostas</span>
                  <input name="participantRegistrationSheetUrl" type="url" [(ngModel)]="profileDraft.participantRegistrationSheetUrl" placeholder="https://docs.google.com/spreadsheets/..." required />
                  <a *ngIf="profileDraft.participantRegistrationSheetUrl" [href]="profileDraft.participantRegistrationSheetUrl" target="_blank" rel="noopener noreferrer">Abrir planilha</a>
                </label>
                <label>
                  <span class="profile-field-label"><mat-icon aria-hidden="true">edit</mat-icon>Link de edição do Google Forms</span>
                  <input name="participantRegistrationFormEditUrl" type="url" [(ngModel)]="profileDraft.participantRegistrationFormEditUrl" placeholder="https://docs.google.com/forms/d/.../edit" required />
                  <a *ngIf="profileDraft.participantRegistrationFormEditUrl" [href]="profileDraft.participantRegistrationFormEditUrl" target="_blank" rel="noopener noreferrer">Abrir edição do formulário</a>
                </label>
              </div>
              <section *ngIf="profile?.participantRegistrationFormUrl" class="registration-invite">
                <h4><mat-icon aria-hidden="true">chat</mat-icon>Convite para enviar pelo WhatsApp</h4>
                <p class="muted">A mensagem inclui seu nome e o link público do formulário. O WhatsApp abrirá para você escolher a pessoa e confirmar o envio.</p>
                <textarea aria-label="Mensagem de convite para o pré-cadastro" [value]="participantRegistrationInviteMessage()" readonly rows="5"></textarea>
                <div class="registration-invite-actions">
                  <button mat-button class="primary save-action" type="button" (click)="shareParticipantRegistrationInvite()">
                    <mat-icon aria-hidden="true">send</mat-icon>
                    Abrir WhatsApp
                  </button>
                  <button mat-button class="secondary-action" type="button" (click)="copyParticipantRegistrationInvite()">
                    <mat-icon aria-hidden="true">content_copy</mat-icon>
                    Copiar mensagem
                  </button>
                </div>
              </section>
              <mat-card-actions align="end" class="profile-actions">
                <button mat-button class="primary save-action" type="submit">Salvar links</button>
              </mat-card-actions>
            </section>
          </form>
          <section *ngIf="user?.role === 'MASTER'" class="master-credentials-panel">
            <h2>Credenciais de acesso</h2>
            <p>Atualize seu nome e e-mail. Para trocar a senha, preencha os campos de nova senha. A senha atual confirma qualquer alteração.</p>
            <form (ngSubmit)="updateMasterCredentials()">
              <label>Nome do usuário<input name="masterCredentialName" [(ngModel)]="masterCredentialName" autocomplete="name" required minlength="2" /></label>
              <label>Senha atual<span class="password-input-wrap"><input name="masterCurrentPassword" [type]="showLoginPassword ? 'text' : 'password'" [(ngModel)]="masterCurrentPassword" autocomplete="current-password" required /><button class="password-visibility-toggle" type="button" (click)="showLoginPassword = !showLoginPassword" [attr.aria-label]="showLoginPassword ? 'Ocultar senha' : 'Exibir senha'"><mat-icon>{{ showLoginPassword ? 'visibility_off' : 'visibility' }}</mat-icon></button></span></label>
              <label>Novo e-mail de acesso<input name="masterCredentialEmail" type="email" [(ngModel)]="masterCredentialEmail" autocomplete="username" required /></label>
              <label>Nova senha (opcional, mínimo 12 caracteres)<span class="password-input-wrap"><input name="masterCredentialPassword" [type]="showNewPassword ? 'text' : 'password'" [(ngModel)]="newPassword" minlength="12" autocomplete="new-password" /><button class="password-visibility-toggle" type="button" (click)="showNewPassword = !showNewPassword" [attr.aria-label]="showNewPassword ? 'Ocultar senha' : 'Exibir senha'"><mat-icon>{{ showNewPassword ? 'visibility_off' : 'visibility' }}</mat-icon></button></span></label>
              <label>Confirme a nova senha<span class="password-input-wrap"><input name="masterCredentialPasswordConfirm" [type]="showConfirmPassword ? 'text' : 'password'" [(ngModel)]="confirmPassword" minlength="12" autocomplete="new-password" /><button class="password-visibility-toggle" type="button" (click)="showConfirmPassword = !showConfirmPassword" [attr.aria-label]="showConfirmPassword ? 'Ocultar senha' : 'Exibir senha'"><mat-icon>{{ showConfirmPassword ? 'visibility_off' : 'visibility' }}</mat-icon></button></span></label>
              <div class="profile-actions"><button class="primary save-action" type="submit">Atualizar perfil e credenciais</button></div>
            </form>
          </section>
          <p *ngIf="profile.deletionRequestedAt" class="muted">Solicitação de exclusão enviada em {{ profile.deletionRequestedAt | date:"dd/MM/yyyy 'às' HH'h'mm" }}.</p>
          <button *ngIf="user?.role === 'PARTICIPANTE'" class="secondary-action" type="button" [disabled]="!!profile.deletionRequestedAt" (click)="requestCoordinatorDeletion()">Solicitar exclusão dos meus dados</button>
          <section *ngIf="user?.role === 'COORDENADOR'" class="detail subscription-card">
            <ng-container *ngIf="coordinatorSubscription?.vipAccess; else monthlySubscriptionDetails">
              <h2>Plano VIP gratuito</h2><p>Seu acesso é gratuito enquanto o master mantiver o plano VIP ativo.</p>
            </ng-container>
            <ng-template #monthlySubscriptionDetails>
              <h2>Mensalidade do sistema</h2><p>Plano mensal, com pagamento registrado pelo administrador master.</p>
              <p>Valor mensal: <strong *ngIf="coordinatorSubscription?.monthlyFee; else noMonthlyFee">{{ coordinatorSubscription.monthlyFee | currency:'BRL' }}</strong><ng-template #noMonthlyFee>A definir pelo master</ng-template></p>
              <p>Pago até: <strong>{{ coordinatorSubscription?.paidUntil ? (coordinatorSubscription.paidUntil | date:'dd/MM/yyyy') : 'Sem pagamento registrado' }}</strong></p>
              <p *ngIf="coordinatorAccessRestricted" class="error">Pagamento pendente. Até a confirmação pelo master, somente este perfil ficará disponível.</p>
            </ng-template>
            <div *ngFor="let invoice of coordinatorSubscription?.invoices" class="master-invoice"><span>{{ invoice.periodStart | date:'MM/yyyy' }} · {{ invoice.amount | currency:'BRL' }} · {{ invoice.paidAt ? 'Pago' : 'Pendente' }}</span></div>
            <button class="secondary-action" type="button" (click)="loadCoordinatorSubscription()">Atualizar status do pagamento</button>
            <button class="secondary-action" type="button" [disabled]="!!profile.deletionRequestedAt" (click)="requestCoordinatorDeletion()">Solicitar exclusão dos dados da conta</button>
          </section>
        </section>
        <mat-expansion-panel
          *ngIf="activeSection === 'events' && showCreate"
          class="event-panel event-editor"
          [expanded]="true"
        >
          <mat-expansion-panel-header>
            <mat-panel-title class="event-panel-title">
              {{ editingEventId ? "Editar evento" : "Novo evento" }}
            </mat-panel-title>
          </mat-expansion-panel-header>
          <form
            class="event-form"
            #eventForm="ngForm"
            (ngSubmit)="eventForm.valid && saveEvent()"
          >
            <section class="event-form-section">
              <h4>Identificação do concurso</h4>
              <div class="form-grid">
                <label for="event-name">
                  Nome do concurso
                  <input id="event-name" name="eventName" [(ngModel)]="eventName" #eventNameInput="ngModel"
                    [attr.aria-describedby]="eventNameInput.invalid && (eventNameInput.touched || eventForm.submitted) ? 'event-name-error' : null"
                    required />
                  <span id="event-name-error" class="error" *ngIf="eventNameInput.invalid && (eventNameInput.touched || eventForm.submitted)">
                    Informe o nome do concurso.
                  </span>
                </label>
              </div>
              <label class="event-description-card">Descrição dos cargos<textarea name="examDescription" rows="3" [(ngModel)]="scheduleDetails.description"></textarea></label>
              <div class="event-form-subarea">
                <h5>Data e banca organizadora</h5>
                <div class="form-grid event-form-fields">
                  <div class="event-form-field">
                    <label for="event-organizer">Órgão / banca organizadora</label>
                    <mat-form-field appearance="outline" subscriptSizing="dynamic">
                      <input matInput id="event-organizer" name="organizer" [(ngModel)]="organizer"
                        [matAutocomplete]="boardOptions" (focus)="loadOrganizers()"
                        placeholder="Busque ou digite um novo nome" />
                      <mat-autocomplete #boardOptions="matAutocomplete">
                        <mat-option *ngFor="let name of matchingOrganizers" [value]="name">{{ name }}</mat-option>
                      </mat-autocomplete>
                      <mat-hint>{{ organizerLoadFailed
                        ? "Sugestões indisponíveis. Digite o nome para salvar com o evento."
                        : "Se faltar uma banca, digite o nome e salve o evento para reutilizá-lo." }}</mat-hint>
                    </mat-form-field>
                  </div>
                  <div class="event-form-field">
                    <label for="event-exam-date">Primeira data de prova</label>
                    <mat-form-field appearance="outline" subscriptSizing="dynamic">
                      <input matInput id="event-exam-date" name="date" [matDatepicker]="datePicker" [(ngModel)]="date" placeholder="dd/mm/aaaa" />
                      <mat-datepicker-toggle matIconSuffix [for]="datePicker"></mat-datepicker-toggle>
                      <mat-datepicker #datePicker></mat-datepicker>
                      <mat-error>Informe uma data válida no formato dd/mm/aaaa.</mat-error>
                    </mat-form-field>
                  </div>
                </div>
              </div>
            </section>
            <section class="event-form-section">
              <div class="event-exam-day-header">
                <h4>Quadro de horários</h4>
                <button mat-icon-button type="button" class="action-icon-button add-icon-action"
                  aria-label="Adicionar dia de prova" matTooltip="Adicionar dia de prova" (click)="addExamDay()">
                  <mat-icon aria-hidden="true">add</mat-icon>
                </button>
              </div>
              @for (day of examScheduleDrafts; track day.schedule; let index = $index) {
                <section class="event-exam-day">
                  <div class="event-exam-day-header">
                    <h5>Dia {{ index + 1 }}</h5>
                    <button *ngIf="additionalExamDays.length" mat-icon-button type="button" class="action-icon-button danger-icon"
                      [attr.aria-label]="'Remover o dia de prova ' + (index + 1)" matTooltip="Remover dia de prova" (click)="removeExamDay(index)">
                      <mat-icon aria-hidden="true">delete</mat-icon>
                    </button>
                  </div>
                  @if (index === 0) {
                    <p class="muted">{{ date ? (date | date:"dd/MM/yyyy") : "Data a definir" }}</p>
                  } @else {
                    <mat-form-field appearance="outline" subscriptSizing="dynamic" class="event-date-field">
                      <mat-label>Data da prova</mat-label>
                      <input matInput [name]="'exam-day-date-' + index" [matDatepicker]="additionalDatePicker"
                        [(ngModel)]="day.date" placeholder="dd/mm/aaaa" required />
                      <mat-datepicker-toggle matIconSuffix [for]="additionalDatePicker"></mat-datepicker-toggle>
                      <mat-datepicker #additionalDatePicker></mat-datepicker>
                      <mat-error>Informe uma data válida no formato dd/mm/aaaa.</mat-error>
                    </mat-form-field>
                  }
                  <div class="event-shift-grid">
                    <fieldset class="event-shift-card">
                      <legend>Manhã</legend>
                      <label>Prova
                        <select [name]="'morningExamType-' + index" [(ngModel)]="day.schedule.morning.examType">
                          <option value="">Selecione</option>
                          <option value="Prova Objetiva">Objetiva</option>
                          <option value="Prova Discursiva">Discursiva</option>
                          <option value="Prova Objetiva e Discursiva">Objetiva/Discursiva</option>
                        </select>
                      </label>
                      <div class="event-shift-fields">
                        <label>Chegada dos Coordenadores<input [name]="'morningCoordinatorArrival-' + index" type="time" [(ngModel)]="day.schedule.morning.coordinatorArrival" /></label>
                        <label>Chegada da Equipe<input [name]="'morningTeamArrival-' + index" type="time" [(ngModel)]="day.schedule.morning.teamArrival" /></label>
                        <label>Conferência e Organização Final do Local<input [name]="'morningVenueCheck-' + index" type="time" [(ngModel)]="day.schedule.morning.venueCheck" /></label>
                        <label>Abertura dos Portões<input [name]="'morningGatesOpen-' + index" type="time" [(ngModel)]="day.schedule.morning.gatesOpen" /></label>
                        <label>Fechamento dos Portões<input [name]="'morningGatesClose-' + index" type="time" [(ngModel)]="day.schedule.morning.gatesClose" /></label>
                        <label>Início da Prova<input [name]="'morningExamStart-' + index" type="time" [(ngModel)]="day.schedule.morning.examStart" /></label>
                        <label>Saída sem o Caderno de Questões<input [name]="'morningExitWithoutBooklet-' + index" type="time" [(ngModel)]="day.schedule.morning.exitWithoutQuestionBooklet" /></label>
                        <label>Saída com o Caderno de Questões<input [name]="'morningExitWithBooklet-' + index" type="time" [(ngModel)]="day.schedule.morning.exitWithQuestionBooklet" /></label>
                        <label>Término sem Tempo Adicional<input [name]="'morningEndWithoutExtra-' + index" type="time" [(ngModel)]="day.schedule.morning.examEndWithoutExtraTime" /></label>
                        <label>Término com Tempo Adicional<input [name]="'morningEndWithExtra-' + index" type="time" [(ngModel)]="day.schedule.morning.examEndWithExtraTime" /></label>
                      </div>
                    </fieldset>
                    <fieldset class="event-shift-card">
                      <legend>Tarde</legend>
                      <label>Prova
                        <select [name]="'afternoonExamType-' + index" [(ngModel)]="day.schedule.afternoon.examType">
                          <option value="">Selecione</option>
                          <option value="Prova Objetiva">Objetiva</option>
                          <option value="Prova Discursiva">Discursiva</option>
                          <option value="Prova Objetiva e Discursiva">Objetiva/Discursiva</option>
                        </select>
                      </label>
                      <div class="event-shift-fields">
                        <label>Chegada dos Coordenadores<input [name]="'afternoonCoordinatorArrival-' + index" type="time" [(ngModel)]="day.schedule.afternoon.coordinatorArrival" /></label>
                        <label>Chegada da Equipe<input [name]="'afternoonTeamArrival-' + index" type="time" [(ngModel)]="day.schedule.afternoon.teamArrival" /></label>
                        <label>Conferência e Organização Final do Local<input [name]="'afternoonVenueCheck-' + index" type="time" [(ngModel)]="day.schedule.afternoon.venueCheck" /></label>
                        <label>Abertura dos Portões<input [name]="'afternoonGatesOpen-' + index" type="time" [(ngModel)]="day.schedule.afternoon.gatesOpen" /></label>
                        <label>Fechamento dos Portões<input [name]="'afternoonGatesClose-' + index" type="time" [(ngModel)]="day.schedule.afternoon.gatesClose" /></label>
                        <label>Início da Prova<input [name]="'afternoonExamStart-' + index" type="time" [(ngModel)]="day.schedule.afternoon.examStart" /></label>
                        <label>Saída sem o Caderno de Questões<input [name]="'afternoonExitWithoutBooklet-' + index" type="time" [(ngModel)]="day.schedule.afternoon.exitWithoutQuestionBooklet" /></label>
                        <label>Saída com o Caderno de Questões<input [name]="'afternoonExitWithBooklet-' + index" type="time" [(ngModel)]="day.schedule.afternoon.exitWithQuestionBooklet" /></label>
                        <label>Término sem Tempo Adicional<input [name]="'afternoonEndWithoutExtra-' + index" type="time" [(ngModel)]="day.schedule.afternoon.examEndWithoutExtraTime" /></label>
                        <label>Término com Tempo Adicional<input [name]="'afternoonEndWithExtra-' + index" type="time" [(ngModel)]="day.schedule.afternoon.examEndWithExtraTime" /></label>
                      </div>
                    </fieldset>
                  </div>
                </section>
              }
            </section>
            <section class="event-form-section">
              <h4>Logística e contato</h4>
              <div class="form-grid event-form-fields">
                <div class="event-form-field">
                  <label for="event-venue-contact">Contato do local</label>
                  <mat-form-field appearance="outline" subscriptSizing="dynamic">
                    <input matInput id="event-venue-contact" name="venueContact" [(ngModel)]="venueContact" />
                  </mat-form-field>
                </div>
                <div class="event-form-field">
                  <label for="event-venue-whatsapp">WhatsApp do local</label>
                  <mat-form-field appearance="outline" subscriptSizing="dynamic">
                    <input matInput id="event-venue-whatsapp" name="venueWhatsapp" type="tel" [(ngModel)]="venueWhatsapp" />
                  </mat-form-field>
                </div>
                <div class="event-form-field">
                  <label for="event-payment-date">Data prevista de pagamento</label>
                  <mat-form-field appearance="outline" subscriptSizing="dynamic">
                    <input matInput id="event-payment-date" name="paymentDate" [matDatepicker]="paymentDatePicker" [(ngModel)]="paymentDate" placeholder="dd/mm/aaaa" />
                    <mat-datepicker-toggle matIconSuffix [for]="paymentDatePicker"></mat-datepicker-toggle>
                    <mat-datepicker #paymentDatePicker></mat-datepicker>
                    <mat-error>Informe uma data válida no formato dd/mm/aaaa.</mat-error>
                  </mat-form-field>
                </div>
              </div>
              <div class="event-training-options">
                <mat-slide-toggle name="onlineTraining" [(ngModel)]="onlineTraining">Treinamento online</mat-slide-toggle>
                <div *ngIf="onlineTraining" class="event-training-link">
                  <label for="event-training-link">Link do treinamento</label>
                  <mat-form-field appearance="outline" subscriptSizing="dynamic">
                    <input matInput id="event-training-link" name="trainingLink" type="url" [(ngModel)]="trainingLink" />
                  </mat-form-field>
                </div>
              </div>
            </section>
            <div class="event-form-actions">
              <button class="primary save-action" type="submit" [disabled]="savingEvent">
                {{ savingEvent ? "Salvando…" : "Salvar" }}
              </button>
              <button type="button" class="quiet cancel-action" [disabled]="savingEvent" (click)="cancelEventEdit()">Cancelar</button>
            </div>
          </form>
        </mat-expansion-panel>
        <div class="section-title" *ngIf="activeSection === 'events'">
          <div>
            <p class="eyebrow">AGENDA</p>
            <h2><mat-icon class="event-heading-icon" aria-hidden="true">event</mat-icon>Todos os eventos</h2>
          </div>
          <span>{{ events.length }} eventos</span>
        </div>
        <div class="event-list" *ngIf="activeSection === 'events'">
          <mat-expansion-panel class="event-panel event-list-panel" *ngFor="let e of events">
            <mat-expansion-panel-header>
              <mat-panel-title class="event-list-title">
                <mat-icon aria-hidden="true">event</mat-icon>
                <span>{{ e.name }}</span>
              </mat-panel-title>
              <mat-panel-description>
                <div class="event-list-header-meta">
                  <span class="event-list-participant-count" *ngIf="user?.role !== 'PARTICIPANTE'">
                    <mat-icon aria-hidden="true">groups</mat-icon>
                    {{ e.participations?.length || 0 }} {{ e.participations?.length === 1 ? "membro da equipe" : "membros da equipe" }}
                  </span>

                </div>
              </mat-panel-description>
            </mat-expansion-panel-header>
            <div *ngIf="user?.role !== 'PARTICIPANTE'" class="event-list-actions panel-content-actions">
                    <button class="secondary-action" type="button" *ngIf="user?.role !== 'PARTICIPANTE'" (click)="openEvent(e)">Gerenciar</button>
                    <button mat-icon-button class="action-icon-button edit-icon-action" type="button" *ngIf="user?.role === 'COORDENADOR'" aria-label="Editar evento" matTooltip="Editar evento" matTooltipPosition="above" (click)="editEvent(e)">
                      <mat-icon aria-hidden="true">edit</mat-icon>
                    </button>
                    <button mat-icon-button class="action-icon-button danger-icon" type="button" *ngIf="user?.role === 'COORDENADOR'" aria-label="Excluir evento" matTooltip="Excluir evento" matTooltipPosition="above" (click)="deleteEvent(e)">
                      <mat-icon aria-hidden="true">delete</mat-icon>
                    </button>
                  </div>
            <div class="event-details">
              <div class="event-details-description-card" *ngIf="e.scheduleDetails?.description">
                <span>Descrição dos cargos</span>
                <p class="event-description">{{ e.scheduleDetails.description }}</p>
              </div>
              <div class="event-details-summary">
                <div>
                  <span>Órgão / banca organizadora</span>
                  <strong>{{ e.organizer || "Não informado" }}</strong>
                </div>
                <div>
                  <span>{{ e.scheduleDetails?.additionalDays?.length ? "Primeira data de prova" : "Data da prova" }}</span>
                  <strong>{{ e.date ? (e.date | date: "dd/MM/yyyy" : "+0000") : "A definir" }}</strong>
                </div>
              </div>
              <section *ngIf="user?.role === 'COORDENADOR' && e.coordinatorId === user?.id" aria-label="Responsáveis">
                <div class="board-members-heading">
                  <h4>Responsáveis</h4>
                  <button mat-icon-button type="button" class="action-icon-button add-icon-action"
                    aria-label="Vincular responsável da banca" matTooltip="Vincular responsável da banca"
                    (click)="addBoardMember(e)">
                    <mat-icon aria-hidden="true">person_add</mat-icon>
                  </button>
                </div>
                <p *ngIf="!e.boardMembers?.length" class="muted">Nenhum responsável vinculado.</p>
                <ul *ngIf="e.boardMembers?.length" class="assistant-list event-team-list">
                  @for (member of e.boardMembers; track member.user.id) {
                    <li>
                      <div class="assistant-card-header">
                        <strong class="assistant-card-name">
                          <mat-icon aria-hidden="true">account_circle</mat-icon>
                          {{ member.user.name }}
                        </strong>
                        <button mat-icon-button type="button" class="action-icon-button danger-icon"
                          [attr.aria-label]="'Remover vínculo de ' + member.user.name" matTooltip="Remover vínculo"
                          (click)="removeBoardMember(e, member.user)">
                          <mat-icon aria-hidden="true">link_off</mat-icon>
                        </button>
                      </div>
                      <div class="assistant-card-allocation">
                        <mat-icon aria-hidden="true">badge</mat-icon>
                        <span>Responsável da banca</span>
                      </div>
                      <div class="assistant-card-allocation">
                        <ng-container *ngTemplateOutlet="whatsappIcon" />
                        <span class="cdk-visually-hidden">WhatsApp</span>
                        <span>{{ formatBrazilianPhone(member.user.phone) || "Não informado" }}</span>
                      </div>
                    </li>
                  }
                </ul>
              </section>
              <ul
                class="assistant-list event-team-list"
                *ngIf="e.coordinator?.name || e.assistants?.length"
                aria-label="Equipe de coordenação"
              >
                <li *ngIf="e.coordinator?.name">
                  <div class="assistant-card-header">
                    <strong class="assistant-card-name">
                      <mat-icon aria-hidden="true">account_circle</mat-icon>
                      {{ e.coordinator.name }}
                    </strong>
                  </div>
                  <div class="assistant-card-allocation">
                    <mat-icon aria-hidden="true">badge</mat-icon>
                    <span>Coordenador responsável</span>
                  </div>
                </li>
                <li *ngFor="let assistant of e.assistants">
                  <div class="assistant-card-header">
                    <strong class="assistant-card-name">
                      <mat-icon aria-hidden="true">account_circle</mat-icon>
                      {{ assistant.user?.name || "Assistente" }}
                    </strong>
                  </div>
                  <div class="assistant-card-allocation">
                    <mat-icon aria-hidden="true">badge</mat-icon>
                    <span>Assistente da coordenação</span>
                  </div>
                  <div class="assistant-card-allocation">
                    <mat-icon aria-hidden="true">location_on</mat-icon>
                    <span>Alocação: {{ assistantFloorLabel(assistant) }}</span>
                  </div>
                </li>
              </ul>
              <h4>Programação</h4>
              @for (schedule of eventExamDays(e); track schedule.date) {
                <section class="event-exam-day">
                  <h4>
                    {{ schedule.date ? (schedule.date | date:"dd/MM/yyyy":"+0000") : "Data a definir" }}
                  </h4>
                  @let morningTimes = eventShiftTimes(schedule, 'morning');
                  @let afternoonTimes = eventShiftTimes(schedule, 'afternoon');
                  @let morningType = schedule.morning?.examType?.trim();
                  @let afternoonType = schedule.afternoon?.examType?.trim();
                  @if (morningType || morningTimes.length || afternoonType || afternoonTimes.length) {
                    <div class="event-shift-details">
                      @if (morningType || morningTimes.length) {
                        <article>
                          <h4>Manhã</h4>
                          <p *ngIf="morningType">{{ morningType }}</p>
                          <dl *ngIf="morningTimes.length">
                            <div *ngFor="let row of morningTimes">
                              <dt>{{ row.label }}</dt>
                              <dd>{{ formatBrazilianTime(row.time) }}</dd>
                            </div>
                          </dl>
                        </article>
                      }
                      @if (afternoonType || afternoonTimes.length) {
                        <article>
                          <h4>Tarde</h4>
                          <p *ngIf="afternoonType">{{ afternoonType }}</p>
                          <dl *ngIf="afternoonTimes.length">
                            <div *ngFor="let row of afternoonTimes">
                              <dt>{{ row.label }}</dt>
                              <dd>{{ formatBrazilianTime(row.time) }}</dd>
                            </div>
                          </dl>
                        </article>
                      }
                    </div>
                  }
                </section>
              }
              <p class="muted" *ngIf="!e.scheduleDetails">
                A programação detalhada ainda não foi cadastrada.
              </p>
              <div class="event-list-footer" *ngIf="user?.role === 'PARTICIPANTE'">
                <span *ngIf="user?.role === 'PARTICIPANTE'">
                  {{ e.participations?.[0]?.assignments?.[0]?.function?.name || "Participação registrada" }}
                </span>
              </div>
            </div>
          </mat-expansion-panel>
          <div *ngIf="!events.length && !loadingEvents && !eventLoadError" class="empty">
            Nenhum evento encontrado.
          </div>
        </div>

        <p
          *ngIf="
            activeSection === 'operations' && !selected && pendingCrudSection
          "
          class="empty crud-instruction"
        >
          Selecione um evento para abrir {{ crudLabel(pendingCrudSection) }}.
        </p>
        <div
          *ngIf="
            activeSection === 'operations' && !selected && canOpenOperations
          "
          class="event-list operation-event-list"
        >
          <button
            class="event operation-list-item"
            *ngFor="let e of events"
            (click)="openEvent(e)"
          >
            <span class="event-list-title">
              <mat-icon aria-hidden="true">event</mat-icon>
              <span>{{ e.name }}</span>
            </span>
            <span class="operation-event-meta">
              <span class="event-list-participant-count" *ngIf="user?.role !== 'PARTICIPANTE'">
                <mat-icon aria-hidden="true">groups</mat-icon>
                {{ e.participations?.length || 0 }} {{ e.participations?.length === 1 ? "membro da equipe" : "membros da equipe" }}
              </span>
              <span class="operation-event-date">{{
                e.date ? (e.date | date: "dd/MM/yyyy" : "+0000") : "Data a definir"
              }}</span>
            </span>
            <span class="operation-cta">
              Abrir operação <mat-icon aria-hidden="true">arrow_forward</mat-icon>
            </span>
          </button>
          <div *ngIf="!events.length && !loadingEvents && !eventLoadError" class="empty">
            Nenhum evento disponível para operação.
          </div>
        </div>

        <mat-card *ngIf="activeSection === 'admin' && user?.role === 'MASTER'" class="master-whatsapp-card">
          <mat-card-header>
            <mat-card-title><mat-icon aria-hidden="true">chat</mat-icon> WhatsApp</mat-card-title>
          </mat-card-header>
          <mat-card-content>
            <app-whatsapp-settings [api]="api" [token]="token" [master]="true" />
          </mat-card-content>
        </mat-card>

        <section class="master-admin" *ngIf="activeSection === 'master-coordinators' && user?.role === 'MASTER'" aria-label="Lista de coordenadores">
          <p *ngIf="loadingMasterCoordinators" class="loading-status" role="status">
            <mat-spinner diameter="20" aria-hidden="true" /> Carregando coordenadores…
          </p>
          <p *ngIf="masterCoordinatorsLoadError" class="error" role="alert">Não foi possível carregar os coordenadores.</p>
          @for (coordinator of sortedMasterCoordinators; track coordinator.id) {
            <div class="master-coordinator-row">
              <mat-expansion-panel class="event-panel master-coordinator">
                <mat-expansion-panel-header>
                  <mat-panel-title class="event-panel-title">
                    <mat-icon aria-hidden="true">account_circle</mat-icon>
                    <span class="master-coordinator-name">{{ coordinator.name }}</span>
                  </mat-panel-title>
                </mat-expansion-panel-header>
                <div class="master-coordinator-details">
                  <p class="profile-field-label">
                    <mat-icon aria-hidden="true">mail</mat-icon>
                    <span class="cdk-visually-hidden">E-mail</span>
                    <span>{{ coordinator.email }}</span>
                  </p>
                  <p class="profile-field-label">
                    <ng-container *ngTemplateOutlet="whatsappIcon" />
                    <span class="cdk-visually-hidden">WhatsApp</span>
                    <span>{{ formatBrazilianPhone(coordinator.phone) || "Não informado" }}</span>
                  </p>
                  <p class="profile-field-label">
                    <mat-icon aria-hidden="true">calendar_today</mat-icon>
                    <span class="cdk-visually-hidden">Data de cadastro</span>
                    <span>{{ coordinator.createdAt | date:'dd/MM/yyyy' }}</span>
                  </p>
                </div>
                <p *ngIf="!coordinator.deletionRequestedAt" class="muted">A exclusão fica disponível após a solicitação do coordenador.</p>
                <div class="master-coordinator-controls">
                  <label *ngIf="!coordinator.vipAccess">Mensalidade (R$)<input type="number" min="0.01" step="0.01" [(ngModel)]="masterFees[coordinator.id]" name="fee-{{ coordinator.id }}"></label>
                  <button *ngIf="!coordinator.vipAccess" class="secondary-action save-action" type="button" (click)="saveCoordinatorFee(coordinator)"><mat-icon aria-hidden="true">save</mat-icon> Salvar valor</button>
                  <button class="secondary-action" type="button" (click)="toggleCoordinatorVip(coordinator)"><mat-icon aria-hidden="true">{{ coordinator.vipAccess ? 'star' : 'star_border' }}</mat-icon> {{ coordinator.vipAccess ? 'Revogar plano VIP' : 'Conceder plano VIP gratuito' }}</button>
                  <button class="secondary-action" type="button" (click)="toggleCoordinator(coordinator)"><mat-icon aria-hidden="true">{{ coordinator.active ? 'block' : 'check_circle' }}</mat-icon> {{ coordinator.active ? 'Inativar acesso' : 'Ativar acesso' }}</button>
                  <button *ngIf="!coordinator.vipAccess" class="secondary-action" type="button" (click)="createCoordinatorInvoice(coordinator)"><mat-icon aria-hidden="true">receipt</mat-icon> Gerar cobrança do mês</button>
                </div>
                <p *ngIf="coordinator.vipAccess" class="muted">Plano VIP ativo desde {{ coordinator.vipGrantedAt | date:'dd/MM/yyyy' }}. Mensalidade dispensada enquanto o plano estiver ativo.</p>
                <p *ngIf="!coordinator.vipAccess && !coordinator.monthlyFee" class="error">Sem mensalidade definida: o coordenador só pode acessar o perfil até receber um plano mensal ou VIP.</p>
                <p *ngIf="coordinator.deletionRequestedAt" class="error">Solicitação de exclusão enviada em {{ coordinator.deletionRequestedAt | date:"dd/MM/yyyy 'às' HH'h'mm" }}.</p>
                <div *ngFor="let invoice of coordinator.subscriptionInvoices" class="master-invoice"><span>{{ invoice.periodStart | date:'MM/yyyy' }} · {{ invoice.amount | currency:'BRL' }} · {{ invoice.paidAt ? ('Pago em ' + (invoice.paidAt | date:'dd/MM/yyyy')) : 'Pendente' }}</span><button class="secondary-action" type="button" (click)="setInvoicePaid(coordinator, invoice, !invoice.paidAt)"><mat-icon aria-hidden="true">{{ invoice.paidAt ? 'undo' : 'check_circle' }}</mat-icon> {{ invoice.paidAt ? 'Desfazer confirmação' : 'Confirmar pagamento' }}</button></div>
                <p *ngIf="!coordinator.subscriptionInvoices?.length" class="muted">Nenhuma cobrança mensal gerada.</p>
              </mat-expansion-panel>
              <div class="master-coordinator-toolbar">
                <button mat-icon-button class="action-icon-button edit-icon-action" type="button"
                  aria-label="Editar coordenador" matTooltip="Editar coordenador" (click)="editCoordinator(coordinator)">
                  <mat-icon aria-hidden="true">edit</mat-icon>
                </button>
                <button mat-icon-button class="action-icon-button danger-icon" type="button"
                  aria-label="Excluir coordenador" matTooltip="Excluir coordenador"
                  [disabled]="!coordinator.deletionRequestedAt" (click)="deleteCoordinator(coordinator)">
                  <mat-icon aria-hidden="true">delete</mat-icon>
                </button>
                <span class="master-coordinator-status" [class.is-active]="coordinator.active">
                  {{ coordinator.active ? "Ativo" : "Inativo" }}
                </span>
              </div>
            </div>
          }
          <p *ngIf="!loadingMasterCoordinators && !masterCoordinatorsLoadError && !masterCoordinators.length" class="empty">Nenhum coordenador cadastrado.</p>
        </section>

        <section *ngIf="activeSection === 'master-board-members' && user?.role === 'MASTER'" aria-label="Cadastro de responsáveis da banca">
          <p *ngIf="loadingBoardAccounts" class="loading-status" role="status">
            <mat-spinner diameter="20" aria-hidden="true" /> Carregando responsáveis…
          </p>
          <p *ngIf="boardAccountsLoadError" class="error" role="alert">Não foi possível carregar os responsáveis da banca.</p>
          <p *ngIf="!loadingBoardAccounts && !boardAccountsLoadError && !boardAccounts.length" class="empty">Nenhum responsável cadastrado.</p>
          <mat-list *ngIf="!loadingBoardAccounts && !boardAccountsLoadError && boardAccounts.length" class="board-account-list" aria-label="Responsáveis cadastrados">
            @for (account of sortedBoardAccounts; track account.id) {
              <mat-list-item>
                <div class="board-account-row">
                  <strong>{{ account.name }}</strong>
                  <span class="profile-field-label">
                    <mat-icon aria-hidden="true">mail</mat-icon>
                    <span class="cdk-visually-hidden">E-mail</span>
                    <span>{{ account.email }}</span>
                  </span>
                  <span class="profile-field-label">
                    <ng-container *ngTemplateOutlet="whatsappIcon" />
                    <span class="cdk-visually-hidden">WhatsApp</span>
                    <span>{{ formatBrazilianPhone(account.phone) || "Não informado" }}</span>
                  </span>
                </div>
              </mat-list-item>
            }
          </mat-list>
        </section>

        <section *ngIf="activeSection === 'master-logs' && user?.role === 'MASTER'" aria-label="Auditoria do sistema">
          <p *ngIf="loadingMasterLogs" class="loading-status" role="status">
            <mat-spinner diameter="20" aria-hidden="true" /> Carregando logs…
          </p>
          <p *ngIf="masterLogsLoadError" class="error" role="alert">Não foi possível carregar os logs do sistema.</p>
          <p *ngIf="!loadingMasterLogs && !masterLogsLoadError && !masterLogs.length" class="empty">Nenhum log registrado.</p>
          <div *ngIf="!loadingMasterLogs && !masterLogsLoadError && masterLogs.length" class="detail master-logs">
            <table aria-label="Logs do sistema">
              <thead><tr><th scope="col">Data</th><th scope="col">Usuário</th><th scope="col">Ação</th><th scope="col">Detalhes</th></tr></thead>
              <tbody>
                <tr *ngFor="let log of masterLogs">
                  <td>{{ log.createdAt | date:"dd/MM/yyyy 'às' HH'h'mm:ss" }}</td>
                  <td>{{ log.actorId || 'Anônimo' }}</td>
                  <td>{{ log.action }}</td>
                  <td>{{ log.details | json }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section
          class="payment-report"
          *ngIf="activeSection === 'payments' && user?.role === 'COORDENADOR'"
          aria-label="Relatório de pagamentos"
        >
          <mat-expansion-panel class="payment-rpa-template-panel">
            <mat-expansion-panel-header>
              <mat-panel-title>
                <mat-icon aria-hidden="true">description</mat-icon>
                Modelo do RPA
              </mat-panel-title>
              <mat-panel-description>
                Personalize os textos dos recibos
              </mat-panel-description>
            </mat-expansion-panel-header>
            <p *ngIf="rpaTemplateLoading" class="muted">
              Carregando modelo do RPA…
            </p>
            <form class="rpa-template-form" (ngSubmit)="saveRpaTemplate()">
              <label>
                Título do recibo
                <input
                  type="text"
                  name="rpa-template-title"
                  maxlength="120"
                  required
                  [(ngModel)]="rpaTemplate.title"
                />
              </label>
              <label>
                Descrição da primeira parte do pagamento
                <textarea
                  name="rpa-template-first-statement"
                  rows="3"
                  maxlength="2000"
                  required
                  [(ngModel)]="rpaTemplate.firstStatement"
                ></textarea>
              </label>
              <label>
                Assinatura da primeira parte
                <input
                  type="text"
                  name="rpa-template-first-signature"
                  maxlength="200"
                  required
                  [(ngModel)]="rpaTemplate.firstSignature"
                />
              </label>
              <label>
                Descrição da segunda parte do pagamento
                <textarea
                  name="rpa-template-second-statement"
                  rows="3"
                  maxlength="2000"
                  required
                  [(ngModel)]="rpaTemplate.secondStatement"
                ></textarea>
              </label>
              <label>
                Assinatura da segunda parte
                <input
                  type="text"
                  name="rpa-template-second-signature"
                  maxlength="200"
                  required
                  [(ngModel)]="rpaTemplate.secondSignature"
                />
              </label>
              <p class="muted rpa-template-tokens">
                  Campos disponíveis: <code>{{ '{{nome}}' }}</code>,
                  <code>{{ '{{cpf}}' }}</code>,
                  <code>{{ '{{evento}}' }}</code>,
                  <code>{{ '{{data_evento}}' }}</code>,
                  <code>{{ '{{funcao}}' }}</code>,
                  <code>{{ '{{ambiente}}' }}</code>,
                  <code>{{ '{{valor_base}}' }}</code>,
                  <code>{{ '{{adicional}}' }}</code>,
                  <code>{{ '{{valor_total}}' }}</code> e
                  <code>{{ '{{status}}' }}</code>.
              </p>
              <div class="rpa-template-actions">
                <button
                  class="primary save-action"
                  type="submit"
                  [disabled]="rpaTemplateLoading || rpaTemplateSaving"
                >
                  <mat-icon aria-hidden="true">save</mat-icon>
                  {{ rpaTemplateSaving ? "Salvando…" : "Salvar modelo" }}
                </button>
                <button
                  class="secondary-action"
                  type="button"
                  [disabled]="rpaTemplateLoading || rpaTemplateSaving"
                  (click)="restoreDefaultRpaTemplate()"
                >
                  Restaurar padrão
                </button>
              </div>
            </form>
          </mat-expansion-panel>
          <div class="payment-report-summary">
            <article class="payment-indicator">
              <span class="stats-label"><mat-icon aria-hidden="true">payments</mat-icon>Total a pagar</span>
              <strong>{{ paymentTotals.due | currency: "BRL" }}</strong>
              <small>Valores definidos nas funções</small>
            </article>
            <article class="payment-indicator paid">
              <span class="stats-label"><mat-icon aria-hidden="true">check_circle</mat-icon>Total pago</span>
              <strong>{{ paymentTotals.paid | currency: "BRL" }}</strong>
              <small>{{ paymentTotals.paidCount }} participantes pagos</small>
            </article>
            <article class="payment-indicator pending">
              <span class="stats-label"><mat-icon aria-hidden="true">schedule</mat-icon>Em aberto</span>
              <strong>{{ paymentTotals.open | currency: "BRL" }}</strong>
              <small>{{ paymentTotals.pendingCount }} participantes pendentes</small>
            </article>
            <article class="payment-indicator undefined">
              <span class="stats-label"><mat-icon aria-hidden="true">help_outline</mat-icon>Sem valor definido</span>
              <strong>{{ paymentTotals.unknownCount }}</strong>
              <small>Participantes sem valor de função</small>
            </article>
          </div>

          <div class="payment-event-list" *ngIf="paymentEvents.length; else noPaymentEvents">
            <mat-expansion-panel class="event-panel payment-event-panel" *ngFor="let paymentEvent of paymentEvents">
              <mat-expansion-panel-header>
                <mat-panel-title class="event-panel-title">
                  <mat-icon aria-hidden="true">event</mat-icon>
                  {{ paymentEvent.name }}
                </mat-panel-title>
                <mat-panel-description>
                  {{ paymentSummary(paymentEvent).paid | currency: "BRL" }} pagos ·
                  {{ paymentSummary(paymentEvent).pendingCount }} pendentes
                </mat-panel-description>
              </mat-expansion-panel-header>
              <div class="payment-event-totals">
                <article class="payment-indicator">
                  <span>Total a pagar</span>
                  <strong>{{ paymentSummary(paymentEvent).due | currency: "BRL" }}</strong>
                </article>
                <article class="payment-indicator paid">
                  <span>Total pago</span>
                  <strong>{{ paymentSummary(paymentEvent).paid | currency: "BRL" }}</strong>
                </article>
                <article class="payment-indicator pending">
                  <span>Em aberto</span>
                  <strong>{{ paymentSummary(paymentEvent).open | currency: "BRL" }}</strong>
                </article>
              </div>
              <div class="payment-event-rpa-actions">
                <button
                  class="payment-rpa-button"
                  type="button"
                  [attr.data-event-id]="paymentEvent.id"
                  [disabled]="!participantsWithRpaAmount(paymentEvent).length"
                  (click)="printEventRpasFromButton($event)"
                >
                  <mat-icon aria-hidden="true">print</mat-icon>
                  Imprimir RPAs ({{ participantsWithRpaAmount(paymentEvent).length }})
                </button>
                <small>
                  Inclui participantes com valor definido, pagos ou pendentes.
                </small>
              </div>
              <div class="payment-participant-list">
                <article class="payment-participant-row" *ngFor="let participant of paymentEvent.participations; let participantIndex = index">
                  <div class="payment-participant-identity">
                    <strong>{{ participant.user?.name || "Participante sem nome" }}</strong>
                    <div class="payment-pix-row">
                      <small class="payment-pix-key">
                        <mat-icon aria-hidden="true">vpn_key</mat-icon>
                        Chave Pix: {{ participantPixDisplay(participant.user) }}
                      </small>
                      <button
                        mat-icon-button
                        class="pix-copy-button"
                        type="button"
                        *ngIf="participant.user?.pixKey"
                        aria-label="Copiar chave Pix"
                        matTooltip="Copiar chave Pix"
                        (click)="copyPixKey(participant)"
                      >
                        <mat-icon>content_copy</mat-icon>
                      </button>
                    </div>
                    <small>{{ participantPaymentFunctionName(paymentEvent, participant) }}</small>
                  </div>
                  <span class="payment-status" [class.is-paid]="participant.paymentDone" [class.is-pending]="!participant.paymentDone">
                    {{ participant.paymentDone ? "Pago" : "Pendente" }}
                  </span>
                  <div class="payment-participant-amounts">
                    <span><small>Valor a pagar</small><strong>{{ participantPaymentAmount(paymentEvent, participant) === null ? "Não definido" : (participantPaymentAmount(paymentEvent, participant) | currency: "BRL") }}</strong><small *ngIf="participantAdditionalPayAmount(participant) > 0">Inclui adicional: {{ participantAdditionalPayAmount(participant) | currency: "BRL" }}</small></span>
                    <span><small>Valor pago</small><strong>{{ participantPaymentAmount(paymentEvent, participant) === null ? "Não definido" : (participant.paymentDone ? (participantPaymentAmount(paymentEvent, participant) | currency: "BRL") : (0 | currency: "BRL")) }}</strong></span>
                  </div>
                  <span class="payment-receipt-status" [class.missing]="!participant.paymentReceipt">
                    {{ participant.paymentReceipt ? "Comprovante anexado: " + participant.paymentReceipt.fileName : "Comprovante não anexado" }}
                  </span>
                  <div class="payment-participant-actions">
                    <button
                      class="payment-rpa-button"
                      type="button"
                      [attr.data-event-id]="paymentEvent.id"
                      [attr.data-participant-index]="participantIndex"
                      [disabled]="participantPaymentAmount(paymentEvent, participant) === null"
                      matTooltip="Defina um valor base para gerar o RPA"
                      (click)="printParticipantRpaFromButton($event)"
                    >
                      <mat-icon aria-hidden="true">print</mat-icon>
                      Gerar / imprimir RPA
                    </button>
                    <button
                      mat-button
                      type="button"
                      *ngIf="participant.paymentDone && participant.paymentNotificationFailed"
                      (click)="retryPaymentNotification(paymentEvent, participant)"
                    >
                      Reenviar aviso de pagamento
                    </button>
                    <button
                      class="payment-confirm-button"
                      [class.confirmed]="participant.paymentDone"
                      type="button"
                      [disabled]="paymentSaving[paymentEvent.id + ':' + participant.userId]"
                      (click)="setPaymentFromReport(paymentEvent, participant, !participant.paymentDone)"
                    >
                      {{ paymentSaving[paymentEvent.id + ':' + participant.userId] ? "Salvando…" : participant.paymentDone ? "Marcar como pendente" : "Confirmar pagamento" }}
                    </button>
                  </div>
                </article>
                <p class="muted" *ngIf="!paymentEvent.participations?.length">Nenhum participante cadastrado neste evento.</p>
              </div>
            </mat-expansion-panel>
          </div>
          <ng-template #noPaymentEvents>
            <div class="empty">Nenhum evento com participantes para exibir no relatório.</div>
          </ng-template>
        </section>

        <section
          class="detail"
          *ngIf="activeSection === 'operations' && selected"
        >
          <div class="section-title">
            <div>
              <p class="eyebrow">VISÃO DO EVENTO</p>
              <h2><mat-icon class="event-heading-icon" aria-hidden="true">event</mat-icon>{{ selected.name }}</h2>
            </div>
            <div>
              <button class="secondary-action" (click)="printScale()">
                Exportar escala / PDF
              </button>
              <button class="quiet" (click)="closeOperation()">
                Voltar à lista
              </button>
            </div>
          </div>
          <div class="stats">
            <article>
              <span class="stats-label"
                ><mat-icon aria-hidden="true">person_add</mat-icon>Equipe necessária</span
              ><b>{{ dashboard?.participantsNeeded || 0 }}</b>
            </article>
            <article>
              <span class="stats-label"
                ><mat-icon aria-hidden="true">groups</mat-icon>Equipe alocada</span
              ><b>{{ dashboard?.participantsAssigned || 0 }}</b>
            </article>
            <article>
              <span class="stats-label"
                ><mat-icon aria-hidden="true">meeting_room</mat-icon>Espaços</span
              ><b>{{ dashboardSpaces.length }}</b>
            </article>
            <article>
              <span class="stats-label"
                ><mat-icon aria-hidden="true">checklist</mat-icon>Checklist concluído</span
              ><b
                >{{ dashboard?.checklist?.checked || 0 }} /
                {{ dashboard?.checklist?.total || 0 }}</b
              >
            </article>
          </div>
          <div class="operations-panels">
          <mat-expansion-panel *ngIf="user?.role === 'COORDENADOR' && selected.coordinatorId === user?.id"
            class="event-panel" id="crud-notices" [expanded]="expandedPanels.notices"
            (expandedChange)="expandedPanels.notices = $event">
            <mat-expansion-panel-header>
              <mat-panel-title class="event-panel-title"><mat-icon aria-hidden="true">campaign</mat-icon>Avisos</mat-panel-title>
            </mat-expansion-panel-header>
            <ng-template matExpansionPanelContent>
              <app-event-notices [api]="api" [token]="token" [eventId]="selected.id"
                [members]="selected.participations || []" [eventName]="selected.name"
                [coordinatorName]="selected.coordinator?.name || user?.name || ''" [onlineTraining]="selected.onlineTraining"
                [trainingLink]="selected.trainingLink" [savedLeadDays]="selected.rsvpLeadDays"
                (leadDaysSaved)="selected.rsvpLeadDays = $event" (rsvpSent)="refreshSelectedEvent()" />
            </ng-template>
          </mat-expansion-panel>

          <mat-expansion-panel
            class="event-panel mailbag-panel"
            id="crud-mailbags"
            [expanded]="expandedPanels.mailbags"
            (expandedChange)="expandedPanels.mailbags = $event"
            *ngIf="canManageSelectedEvent"
            ><mat-expansion-panel-header
              ><mat-panel-title class="event-panel-title"><mat-icon aria-hidden="true">markunread_mailbox</mat-icon>Malotes</mat-panel-title
              ><mat-panel-description>{{
                selected.operationStatus === "EM_ANDAMENTO"
                  ? "Em andamento"
                  : selected.operationStatus === "ENCERRADO"
                    ? "Encerrado"
                    : "Não iniciado"
              }}</mat-panel-description
              ></mat-expansion-panel-header
            >
             <div class="panel-content-actions" *ngIf="selected.operationStatus === 'EM_ANDAMENTO'">
              <button
                mat-icon-button
                class="action-icon-button add-icon-action"
                type="button"
                aria-label="Registrar recebimento de malote"
                matTooltip="Registrar recebimento de malote"
                matTooltipPosition="above"
                (click)="openMailbagReceiptPopup()"
              >
                <mat-icon>move_to_inbox</mat-icon>
              </button>
            </div>
            <button
              class="primary"
              type="button"
              *ngIf="selected.operationStatus === 'NAO_INICIADO'"
              (click)="startEventOperation()"
            >
              Iniciar evento
            </button>
            <button
              class="secondary-action"
              type="button"
              *ngIf="selected.operationStatus === 'ENCERRADO'"
              (click)="reopenEventOperation()"
            >
              Reabrir operação (voltar ao status inicial)
            </button>
            <article class="mailbag-card" *ngFor="let bag of selected.mailbags">
              <header class="mailbag-card-header">
                <div>
                  <span class="mailbag-link-label">MALOTE · ETIQUETA {{ bag.labelId }}</span>
                  <h4>Histórico da operação deste malote</h4>
                </div>
                <span class="mailbag-shared-id">{{ bag.labelId }}</span>
              </header>
              <div class="mailbag-process-grid">
                <section class="mailbag-process">
                  <header class="mailbag-process-header">
                    <span class="mailbag-step">ETAPA 1</span>
                    <div>
                      <h5>Recebimento das provas</h5>
                      <p>Chegada do malote ao local da operação</p>
                    </div>
                    <span class="mailbag-process-status done" *ngIf="getMailbagCheck(bag, 'ABERTURA')">Recebido</span>
                  </header>
                  <ng-container *ngIf="getMailbagCheck(bag, 'ABERTURA') as c">
                    <div *ngIf="editingMailbagCheckId !== c.id" class="mailbag-check-detail">
                      <p><strong>Lacre:</strong> {{ c.sealId }} · {{ c.sealStatus }}</p>
                      <p><strong>Data:</strong> {{ (c.updatedAt || c.createdAt) | date: "dd/MM/yyyy 'às' HH'h'mm" }}<small *ngIf="c.updatedAt"> · Atualizado</small></p>
                      <p *ngIf="c.observation"><strong>Observação:</strong> {{ c.observation }}</p>
                      <img *ngIf="c.photoData" class="bag-photo" [src]="c.photoData" alt="Foto do recebimento das provas" />
                      <div class="mailbag-process-actions">
                        <button class="quiet" type="button" (click)="viewMailbagCheck(bag, c)">Visualizar recebimento</button>
                        <button class="secondary-action" type="button" *ngIf="selected.operationStatus === 'ENCERRADO' || hasClosingCheck(bag)" (click)="editMailbagCheck(c)">Editar conferência</button>
                      </div>
                    </div>
                    <form class="form-grid mailbag-edit-form" *ngIf="editingMailbagCheckId === c.id" (ngSubmit)="saveMailbagCheck(bag, c)">
                      <h5>Editar recebimento</h5>
                      <label>Número do lacre<input name="edit-open-seal-{{ c.id }}" [(ngModel)]="mailbagCheckDraft.sealId" required /></label>
                      <label>Estado do lacre<select name="edit-open-status-{{ c.id }}" [(ngModel)]="mailbagCheckDraft.sealStatus"><option value="INTEGRO">Íntegro</option><option value="VIOLADO">Violado</option><option value="AUSENTE">Ausente</option></select></label>
                      <label>Observação<input name="edit-open-observation-{{ c.id }}" [(ngModel)]="mailbagCheckDraft.observation" /></label>
                      <label>Substituir foto (opcional)<input type="file" accept="image/*" (change)="readBagPhoto($event, mailbagCheckDraft)" /></label>
                      <img *ngIf="mailbagCheckDraft.photoData" class="bag-photo" [src]="mailbagCheckDraft.photoData" alt="Foto atual do recebimento" />
                      <mat-slide-toggle class="check-label" name="edit-open-visual-{{ c.id }}" [(ngModel)]="mailbagCheckDraft.visualConfirmed">Confirmei visualmente a etiqueta e o lacre</mat-slide-toggle>
                      <button class="primary save-action" type="submit">Salvar recebimento</button><button class="quiet cancel-action" type="button" (click)="cancelEditMailbagCheck()">Cancelar</button>
                    </form>
                  </ng-container>
                </section>
                <section class="mailbag-process dispatch-process">
                  <header class="mailbag-process-header">
                    <span class="mailbag-step">ETAPA 2</span>
                    <div>
                      <h5>Envio do malote ao correio</h5>
                      <p>Conferência de saída do mesmo malote {{ bag.labelId }}</p>
                    </div>
                    <span class="mailbag-process-status done" *ngIf="hasClosingCheck(bag)">Enviado</span>
                    <span class="mailbag-process-status pending" *ngIf="!hasClosingCheck(bag)">Pendente</span>
                  </header>
                  <ng-container *ngIf="getMailbagCheck(bag, 'FECHAMENTO') as c">
                    <div *ngIf="editingMailbagCheckId !== c.id" class="mailbag-check-detail">
                      <p><strong>Lacre na saída:</strong> {{ c.sealId }} · {{ c.sealStatus }}</p>
                      <p><strong>Data:</strong> {{ (c.updatedAt || c.createdAt) | date: "dd/MM/yyyy 'às' HH'h'mm" }}<small *ngIf="c.updatedAt"> · Atualizado</small></p>
                      <p *ngIf="c.observation"><strong>Observação:</strong> {{ c.observation }}</p>
                      <p *ngIf="c.occurrence"><strong>Ocorrência:</strong> {{ c.occurrence }}</p>
                      <img *ngIf="c.photoData" class="bag-photo" [src]="c.photoData" alt="Foto do envio do malote ao correio" />
                      <div class="mailbag-process-actions">
                        <button class="quiet" type="button" (click)="viewMailbagCheck(bag, c)">Visualizar envio</button>
                        <button class="secondary-action" type="button" (click)="editMailbagCheck(c)">Editar conferência</button>
                      </div>
                    </div>
                    <form class="form-grid mailbag-edit-form" *ngIf="editingMailbagCheckId === c.id" (ngSubmit)="saveMailbagCheck(bag, c)">
                      <h5>Editar envio ao correio</h5>
                      <label>Lacre conferido na saída<input name="edit-close-seal-{{ c.id }}" [(ngModel)]="mailbagCheckDraft.sealId" required /></label>
                      <label>Estado do lacre<select name="edit-close-status-{{ c.id }}" [(ngModel)]="mailbagCheckDraft.sealStatus"><option value="INTEGRO">Íntegro</option><option value="VIOLADO">Violado</option><option value="AUSENTE">Ausente</option></select></label>
                      <label>Observação / divergência<input name="edit-close-observation-{{ c.id }}" [(ngModel)]="mailbagCheckDraft.observation" /></label>
                      <label>Ocorrência<input name="edit-close-occurrence-{{ c.id }}" [(ngModel)]="mailbagCheckDraft.occurrence" /></label>
                      <label>Substituir foto (opcional)<input type="file" accept="image/*" (change)="readBagPhoto($event, mailbagCheckDraft)" /></label>
                      <img *ngIf="mailbagCheckDraft.photoData" class="bag-photo" [src]="mailbagCheckDraft.photoData" alt="Foto atual do envio" />
                      <mat-slide-toggle class="check-label" name="edit-close-visual-{{ c.id }}" [(ngModel)]="mailbagCheckDraft.visualConfirmed">Confirmei visualmente o lacre na saída</mat-slide-toggle>
                      <button class="primary save-action" type="submit">Salvar envio</button><button class="quiet cancel-action" type="button" (click)="cancelEditMailbagCheck()">Cancelar</button>
                    </form>
                  </ng-container>
                  <form class="form-grid mailbag-dispatch-form" *ngIf="selected.operationStatus === 'EM_ANDAMENTO' && !hasClosingCheck(bag)" (ngSubmit)="saveClosingCheck(bag)">
                    <label>Lacre conferido para envio<input name="close-seal-{{ bag.id }}" [(ngModel)]="bag.closeDraft.sealId" required /></label>
                    <label>Estado do lacre<select name="close-status-{{ bag.id }}" [(ngModel)]="bag.closeDraft.sealStatus"><option value="INTEGRO">Íntegro</option><option value="VIOLADO">Violado</option><option value="AUSENTE">Ausente</option></select></label>
                    <label>Observação / divergência<input name="close-observation-{{ bag.id }}" [(ngModel)]="bag.closeDraft.observation" /></label>
                    <label>Ocorrência (se não puder conferir)<input name="close-occurrence-{{ bag.id }}" [(ngModel)]="bag.closeDraft.occurrence" /></label>
                    <label>Foto do malote para envio<input type="file" accept="image/*" (change)="readBagPhoto($event, bag.closeDraft)" /></label>
                    <mat-slide-toggle class="check-label" name="close-visual-{{ bag.id }}" [(ngModel)]="bag.closeDraft.visualConfirmed">Confirmei visualmente o lacre na saída</mat-slide-toggle>
                    <button class="primary" type="submit">Registrar envio ao correio</button>
                  </form>
                </section>
              </div>
            </article>
            <p *ngIf="!selected.mailbags?.length" class="muted">
              Nenhum malote registrado.
            </p>
            <mat-card-actions align="end" class="mailbag-finish-actions" *ngIf="selected.operationStatus === 'EM_ANDAMENTO'">
              <button class="secondary-action" type="button" (click)="finishEventOperation()">
                Finalizar operação após os envios
              </button>
            </mat-card-actions></mat-expansion-panel
          >
          <ng-container *ngTemplateOutlet="eventTeamPanel"></ng-container>
          <mat-expansion-panel
            class="event-panel"
            id="crud-structure"
            [expanded]="expandedPanels.structure"
            (expandedChange)="expandedPanels.structure = $event"
            ><mat-expansion-panel-header
              ><mat-panel-title class="event-panel-title"><mat-icon aria-hidden="true">account_tree</mat-icon>Mapa do local</mat-panel-title
              ><mat-panel-description
                >{{ selected.venues?.length || 0 }} unidades /
                prédios</mat-panel-description
              ></mat-expansion-panel-header
            >
             <div class="panel-content-actions" *ngIf="user?.role === 'COORDENADOR'">
               <button mat-icon-button class="action-icon-button add-icon-action" type="button" aria-label="Cadastrar unidade" matTooltip="Cadastrar unidade" matTooltipPosition="above" (click)="addVenue()"><mat-icon>domain_add</mat-icon></button>
             </div>
            <section class="location-panel" *ngIf="canManageSelectedEvent">
              <div class="location-report-actions">
                <button
                  mat-button
                  type="button"
                  class="secondary-action"
                  (click)="printRoomStudentReport()"
                >
                  <mat-icon aria-hidden="true">print</mat-icon>
                  Imprimir relatório de alunos por sala
                </button>
              </div>
              <div class="venue-entry-wrap" *ngFor="let venue of selected.venues">
                <mat-expansion-panel #venueExpansionPanel class="venue-entry">
                <mat-expansion-panel-header class="venue-header">
                  <!-- Informações da unidade -->
                  <mat-panel-title class="venue-info">
                    <mat-icon>domain_add</mat-icon>
                    <span class="hierarchy-name">{{ venue.name }}</span>
                  </mat-panel-title>
                  <mat-panel-description class="venue-description">
                      <mat-icon>edit_location_alt</mat-icon> {{ venue.address || "Endereço não informado" }}
                  </mat-panel-description>
                </mat-expansion-panel-header>
                <mat-card-content>
                  <form
                    class="structure-edit-form"
                    *ngIf="editingVenueId === venue.id"
                    (ngSubmit)="saveVenue(venue)"
                  >
                    <label
                      >Nome da unidade<input
                        class="hierarchy-name"
                        name="edit-unit-name-{{ venue.id }}"
                        [(ngModel)]="editingVenueName"
                        required /></label
                    ><label
                      >Endereço<input
                        name="edit-venue-address-{{ venue.id }}"
                        [(ngModel)]="editingVenueAddress" /></label
                    ><label
                      >Observações<input
                        name="edit-venue-notes-{{ venue.id }}"
                        [(ngModel)]="editingVenueNotes" /></label
                    ><mat-card-actions
                      align="end"
                      class="location-form-actions"
                    >
                      <button mat-button class="save-action" type="submit">Salvar</button>
                      <button
                        mat-button
                        class="cancel-action"
                        type="button"
                        (click)="cancelEditVenue()"
                      >
                        Cancelar
                      </button>
                    </mat-card-actions>
                  </form>

                  <div class="building-entry-wrap" *ngFor="let building of sortedBuildings(venue)">
                    <mat-expansion-panel #buildingExpansionPanel class="building-entry">
                    <mat-expansion-panel-header class="structure-header">
                        <mat-panel-title class="structure-info">
                          <mat-icon aria-hidden="true">add_business</mat-icon>
                          <div class="structure-info-copy">
                            <span class="hierarchy-name">{{ building.name }}</span>
                            <small class="structure-allocation-summary">{{ buildingAllocationSummary(building) }}</small>
                          </div>
                        </mat-panel-title>
                        <mat-panel-description class="structure-description">
                          Prédio
                        </mat-panel-description>
                    </mat-expansion-panel-header>
                    <mat-card-content>
                      <form
                        class="structure-edit-form"
                        *ngIf="editingBuildingId === building.id"
                        (ngSubmit)="saveBuilding(venue, building)"
                      >
                        <label
                          >Nome do prédio<input
                            class="hierarchy-name"
                            name="edit-building-name-{{ building.id }}"
                            [(ngModel)]="editingBuildingName"
                            required /></label
                        ><mat-card-actions
                          align="end"
                          class="location-form-actions"
                        >
                          <button mat-button class="save-action" type="submit">Salvar</button>
                          <button
                            mat-button
                            class="cancel-action"
                            type="button"
                            (click)="cancelEditBuilding()"
                          >
                            Cancelar
                          </button>
                        </mat-card-actions>
                      </form>

                      <div class="floor-entry-wrap" *ngFor="let floor of sortedFloors(building)">
                        <mat-expansion-panel #floorExpansionPanel class="floor-entry">
                        <mat-expansion-panel-header class="structure-header">
                            <mat-panel-title class="structure-info">
                              <mat-icon aria-hidden="true">layers</mat-icon>
                              <div class="structure-info-copy">
                                <span class="hierarchy-name">{{ floor.name }}</span>
                                <small *ngIf="floor.code">Código · {{ floor.code }}</small>
                                <small class="structure-allocation-summary">{{ floorAllocationSummary(floor) }}</small>
                              </div>
                            </mat-panel-title>
                            <mat-panel-description class="structure-description">Andar / pavimento</mat-panel-description>
                        </mat-expansion-panel-header>
                        <mat-card-content>
                          <form
                            class="structure-edit-form"
                            *ngIf="editingFloorId === floor.id"
                            (ngSubmit)="saveFloor(building, floor)"
                          >
                            <label
                              >Nome do andar / pavimento<input
                                class="hierarchy-name"
                                name="edit-floor-name-{{ floor.id }}"
                                [(ngModel)]="editingFloorName"
                                required /></label
                            ><label
                              >Código<input
                                name="edit-floor-code-{{ floor.id }}"
                                [(ngModel)]="editingFloorCode"
                                placeholder="Ex.: A01" /></label
                            ><mat-card-actions
                              align="end"
                              class="location-form-actions"
                            >
                              <button mat-button class="save-action" type="submit">Salvar</button>
                              <button
                                mat-button
                                class="cancel-action"
                                type="button"
                                (click)="cancelEditFloor()"
                              >
                                Cancelar
                              </button>
                            </mat-card-actions>
                          </form>

                          <mat-card
                            class="space-card"
                            appearance="outlined"
                            *ngFor="let space of mapFloorSpaces(floor)"
                            ><mat-card-content>
                              <form
                                class="space-edit-form"
                                *ngIf="editingSpaceId === space.id"
                                (ngSubmit)="saveSpace(floor, space)"
                              >
                                <label
                                  >Nome do ambiente<input
                                    class="hierarchy-name"
                                    name="edit-space-{{ space.id }}"
                                    [(ngModel)]="editingSpaceName"
                                    required /></label
                                ><label
                                  >Tipo de ambiente<select
                                    name="edit-type-{{ space.id }}"
                                    [(ngModel)]="editingSpaceType"
                                  >
                                    <option value="SALA">Sala</option>
                                    <option value="CORREDOR">Corredor</option>
                                    <option value="BANHEIRO">Banheiro</option>
                                    <option value="SALA_COORDENACAO">
                                      Sala de coordenação
                                    </option>
                                  </select></label
                                ><label
                                  *ngIf="editingSpaceType !== 'SALA_COORDENACAO'"
                                  >Equipe necessária<input
                                    name="edit-staff-{{ space.id }}"
                                    type="number"
                                    min="0"
                                    [(ngModel)]="editingSpaceStaff" /></label
                                ><label *ngIf="editingSpaceType === 'SALA'"
                                  >Capacidade de alunos<input
                                    name="edit-student-capacity-{{ space.id }}"
                                    type="number"
                                    min="0"
                                    step="1"
                                    [(ngModel)]="editingSpaceCapacity" /></label
                                ><div
                                  *ngIf="editingSpaceType === 'SALA'"
                                  class="space-time-setting"
                                >
                                  <span>Tempo adicional</span>
                                  <div
                                    class="space-time-toggle"
                                    role="group"
                                    aria-label="Tempo adicional na sala"
                                  >
                                    <button
                                      mat-button
                                      type="button"
                                      [class.selected]="!editingSpaceHasAdditionalTime"
                                      [attr.aria-pressed]="!editingSpaceHasAdditionalTime"
                                      (click)="editingSpaceHasAdditionalTime = false"
                                    >Não</button>
                                    <button
                                      mat-button
                                      type="button"
                                      [class.selected]="editingSpaceHasAdditionalTime"
                                      [attr.aria-pressed]="editingSpaceHasAdditionalTime"
                                      (click)="editingSpaceHasAdditionalTime = true"
                                    >Sim</button>
                                  </div>
                                </div
                                ><label
                                  *ngIf="editingSpaceType !== 'SALA_COORDENACAO'"
                                  >Adicionar membro à equipe (opcional)<select
                                    name="edit-space-participant-{{ space.id }}"
                                    [(ngModel)]="editingSpaceParticipantId"
                                  >
                                    <option value="">Não adicionar agora</option>
                                    <option
                                      *ngIf="!unassignedParticipants().length"
                                      disabled
                                      value=""
                                    >
                                      Nenhum membro da equipe sem alocação
                                    </option>
                                    <option
                                      *ngFor="let p of unassignedParticipants()"
                                      [value]="p.id"
                                    >
                                      {{ p.user?.name || "Membro da equipe" }}
                                    </option>
                                  </select></label
                                ><mat-card-actions
                                  align="end"
                                  class="location-form-actions"
                                >
                                  <button mat-button class="save-action" type="submit">Salvar</button>
                                  <button
                                    mat-button
                                    class="cancel-action"
                                    type="button"
                                    (click)="cancelEditSpace()"
                                  >
                                    Cancelar
                                  </button>
                                </mat-card-actions>
                              </form>
                              <div *ngIf="editingSpaceId !== space.id">
                                <div class="space-summary-row">
                                  <span class="space-summary-name">
                                    <mat-icon aria-hidden="true">meeting_room</mat-icon>
                                    {{ spaceTypeLabel(space.type) }}:
                                    <strong class="hierarchy-name">{{ space.name }}</strong>
                                  </span>
                                  <span class="space-summary-meta">
                                    <span>
                                      <mat-icon aria-hidden="true">groups</mat-icon>
                                      {{ spaceAssignedCount(space) }}/{{ space.requiredStaff }}
                                      alocados
                                    </span>
                                  </span>
                                </div>
                                <div
                                  class="room-student-summary"
                                  *ngIf="space.type === 'SALA'"
                                >
                                  <span>
                                    Tempo adicional: {{ space.hasAdditionalTime ? "Sim" : "Não" }}
                                  </span>
                                  <span>
                                    Capacidade:
                                    {{ space.studentCapacity || "Não informada" }}
                                  </span>
                                  <span>Presentes: {{ space.studentsPresent || 0 }}</span>
                                  <span>Ausentes: {{ space.studentsAbsent || 0 }}</span>
                                  <span>Incluídos: {{ space.studentsIncluded || 0 }}</span>
                                  <span>
                                    Transferidos: {{ space.studentsTransferred || 0 }}
                                  </span>
                                  <span
                                    class="room-student-total"
                                    [class.over-capacity]="spaceCapacityExceeded(space)"
                                  >
                                    Total na sala: {{ spaceStudentOccupancy(space) }}
                                    <ng-container *ngIf="space.studentCapacity">
                                      / {{ space.studentCapacity }}
                                    </ng-container>
                                  </span>
                                  <p
                                    *ngIf="spaceCapacityExceeded(space)"
                                    class="room-capacity-warning"
                                  >
                                    O total registrado excede a capacidade da sala.
                                  </p>
                                </div>
                                <section
                                  class="space-participants-section"
                                  *ngIf="participantsAtSpace(space).length"
                                >
                                  <h4 class="space-participants-heading">Equipe alocada</h4>
                                  <ul class="space-participants">
                                    <li
                                      class="space-participant-row"
                                      *ngFor="let assigned of participantsAtSpace(space)"
                                    >
                                      <span>{{ assigned.name }}</span>
                                      <button
                                        mat-button
                                        type="button"
                                        *ngIf="user?.role === 'COORDENADOR'"
                                        class="danger-icon space-unassign-button"
                                        [disabled]="unassigningAssignmentId === (assigned.assignmentId || assigned.userId)"
                                        [attr.aria-label]="'Retirar ' + assigned.name + ' deste ambiente'"
                                        (pointerdown)="unassignOnPointerDown($event, assigned)"
                                        (click)="unassignOnClick($event, assigned)"
                                      >
                                        <mat-icon>person_off</mat-icon>
                                        <span>{{ unassigningAssignmentId === (assigned.assignmentId || assigned.userId) ? "Desalocando…" : "Desalocar" }}</span>
                                      </button>
                                    </li>
                                  </ul>
                                </section>
                              </div> </mat-card-content
                            ><mat-card-actions
                              align="end"
                              *ngIf="editingSpaceId !== space.id"
                              ><button
                                mat-icon-button
                                type="button"
                                class="action-icon-button edit-icon-action"
                                aria-label="Editar ambiente"
                                matTooltip="Editar ambiente"
                                matTooltipPosition="above"
                                (click)="venueExpansionPanel.open(); buildingExpansionPanel.open(); floorExpansionPanel.open(); editSpace(space)"
                              >
                                <mat-icon>edit</mat-icon></button
                              ><button
                                mat-icon-button
                                type="button"
                                class="action-icon-button danger-icon"
                                aria-label="Excluir ambiente"
                                matTooltip="Excluir ambiente"
                                matTooltipPosition="above"
                                (click)="deleteSpace(floor, space)"
                              >
                                <mat-icon>delete</mat-icon>
                              </button></mat-card-actions
                            ></mat-card
                          >
                          <p *ngIf="!mapFloorSpaces(floor).length" class="muted">
                            Nenhum ambiente neste andar.
                          </p>
                        </mat-card-content>
                        </mat-expansion-panel>
                        <div class="structure-header-actions">
                          <button
                            mat-button
                            type="button"
                            *ngIf="floorRoomSpaces(floor).length"
                            class="secondary-action floor-student-count-action header-action"
                            [attr.aria-label]="'Registrar quantitativos das salas do andar ' + floor.name"
                            matTooltip="Registrar quantitativos de todas as salas deste andar"
                            matTooltipPosition="above"
                            (click)="registerFloorRoomStudentCounts(floor)"
                          >
                            <mat-icon>fact_check</mat-icon>
                            Registrar Quantitativo
                          </button>
                          <button
                            mat-icon-button
                            type="button"
                            class="action-icon-button add-icon-action header-action"
                            aria-label="Adicionar ambiente"
                            matTooltip="Adicionar ambiente"
                            matTooltipPosition="above"
                            (click)="addSpace(floor)"
                          >
                            <mat-icon>meeting_room</mat-icon>
                          </button>
                          <button
                            mat-icon-button
                            type="button"
                            *ngIf="editingFloorId !== floor.id"
                            class="action-icon-button edit-icon-action"
                            aria-label="Editar andar"
                            matTooltip="Editar andar / pavimento"
                            matTooltipPosition="above"
                            (click)="venueExpansionPanel.open(); buildingExpansionPanel.open(); floorExpansionPanel.open(); editFloor(floor)"
                          >
                            <mat-icon>edit</mat-icon>
                          </button>
                          <button
                            mat-icon-button
                            type="button"
                            *ngIf="editingFloorId !== floor.id"
                            class="action-icon-button danger-icon"
                            aria-label="Excluir andar"
                            matTooltip="Excluir andar / pavimento"
                            matTooltipPosition="above"
                            (click)="deleteFloor(building, floor)"
                          >
                            <mat-icon>delete</mat-icon>
                          </button>
                        </div>
                      </div>
                      <p *ngIf="!building.floors?.length" class="muted">
                        Nenhum andar cadastrado neste prédio.
                      </p>
                    </mat-card-content>
                  </mat-expansion-panel>
                  <div class="structure-header-actions">
                    <button
                      mat-icon-button
                      type="button"
                      class="action-icon-button add-icon-action header-action"
                      aria-label="Adicionar andar ou pavimento"
                      matTooltip="Adicionar andar ou pavimento"
                      matTooltipPosition="above"
                      (click)="addFloor(building)"
                    >
                      <mat-icon>layers</mat-icon>
                    </button>
                    <button
                      mat-icon-button
                      type="button"
                      *ngIf="editingBuildingId !== building.id"
                      class="action-icon-button edit-icon-action"
                      aria-label="Editar prédio"
                      matTooltip="Editar prédio"
                      matTooltipPosition="above"
                      (click)="venueExpansionPanel.open(); buildingExpansionPanel.open(); editBuilding(building)"
                    >
                      <mat-icon>edit</mat-icon>
                    </button>
                    <button
                      mat-icon-button
                      type="button"
                      *ngIf="editingBuildingId !== building.id"
                      class="action-icon-button danger-icon"
                      aria-label="Excluir prédio"
                      matTooltip="Excluir prédio"
                      matTooltipPosition="above"
                      (click)="deleteBuilding(venue, building)"
                    >
                      <mat-icon>delete</mat-icon>
                    </button>
                  </div>
                </div>
                  <p *ngIf="!venue.buildings?.length" class="muted">
                    Nenhum prédio cadastrado nesta unidade.
                  </p>
                </mat-card-content>
                </mat-expansion-panel>
                <div class="venue-actions" *ngIf="editingVenueId !== venue.id">
                  <button
                    mat-icon-button
                    type="button"
                    class="action-icon-button add-icon-action"
                    aria-label="Adicionar prédio"
                    matTooltip="Adicionar prédio"
                    matTooltipPosition="above"
                    (click)="addBuilding(venue)"
                  >
                    <mat-icon>add_business</mat-icon>
                  </button>
                  <button
                    mat-icon-button
                    type="button"
                    class="action-icon-button edit-icon-action"
                    aria-label="Editar unidade"
                    matTooltip="Editar unidade"
                    matTooltipPosition="above"
                    (click)="venueExpansionPanel.open(); editVenue(venue)"
                  >
                    <mat-icon>edit</mat-icon>
                  </button>
                  <button
                    mat-icon-button
                    type="button"
                    class="action-icon-button danger-icon"
                    aria-label="Excluir unidade"
                    matTooltip="Excluir unidade"
                    matTooltipPosition="above"
                    (click)="deleteVenue(venue)"
                  >
                    <mat-icon>delete</mat-icon>
                  </button>
                </div>
              </div>
              <p *ngIf="!selected.venues?.length" class="muted">
                Adicione uma unidade para cadastrar prédios, andares, setores e
                ambientes.
              </p>
            </section></mat-expansion-panel
          >

          <ng-template #eventTeamPanel>
          <mat-expansion-panel
            class="event-panel"
            id="crud-participants"
            [expanded]="expandedPanels.participants"
            (expandedChange)="expandedPanels.participants = $event"
            ><mat-expansion-panel-header
              ><mat-panel-title class="event-panel-title"><mat-icon aria-hidden="true">groups</mat-icon>Equipe</mat-panel-title
              ><mat-panel-description
                >{{
                  selected.participations?.length || 0
                }}
                membros</mat-panel-description
              ></mat-expansion-panel-header
            >
             <div class="panel-content-actions" *ngIf="user?.role === 'COORDENADOR'">
               <button type="button" class="secondary-action" (click)="refreshSelectedEvent()"
                 matTooltip="Recarrega a equipe do evento para exibir quem já aceitou o convite." matTooltipPosition="above">
                 Atualizar equipe
               </button>
               <button type="button" class="secondary-action" [disabled]="sendingParticipantInvitation" (click)="inviteParticipant()"
                 matTooltip="Selecione um participante do catálogo para enviar um link de confirmação pelo WhatsApp." matTooltipPosition="above">
                 <mat-icon aria-hidden="true">mail_outline</mat-icon> Convidar por WhatsApp
               </button>
               <button mat-icon-button class="action-icon-button add-icon-action" type="button" aria-label="Adicionar membro à equipe" matTooltip="Adicionar membro à equipe" matTooltipPosition="above" (click)="addParticipant()"><mat-icon>person_add</mat-icon></button>
             </div>
            <div class="team-allocation-section">
              <ul
                class="assistant-list event-team-list coordinator-team-list"
                aria-label="Equipe de coordenação"
              >
                <li>
                  <div class="assistant-card-header">
                    <strong class="assistant-card-name">
                      <mat-icon aria-hidden="true">account_circle</mat-icon>
                      {{ selected.coordinator?.name || user?.name || "Não informado" }}
                    </strong>
                    <button
                      mat-button
                      type="button"
                      *ngIf="user?.role === 'COORDENADOR'"
                      class="secondary-action"
                      (click)="selectCoordinatorRoom()"
                    >
                      <mat-icon>meeting_room</mat-icon>
                      {{ selected.coordinatorSpaceId ? "Alterar sala" : "Definir sala" }}
                    </button>
                  </div>
                  <div class="assistant-card-allocation">
                    <mat-icon aria-hidden="true">badge</mat-icon>
                    <span>Coordenador responsável</span>
                  </div>
                  <div class="assistant-card-allocation">
                    <mat-icon aria-hidden="true">meeting_room</mat-icon>
                    <span>Sala de coordenação: {{ coordinatorRoomLabel() }}</span>
                  </div>
                  <small *ngIf="!coordinatorRoomSpaces.length">
                    Cadastre uma sala de coordenação para definir o local do coordenador.
                  </small>
                </li>
                <li *ngFor="let assistant of selected.assistants">
                  <div class="assistant-card-header">
                    <strong class="assistant-card-name">
                      <mat-icon aria-hidden="true">account_circle</mat-icon>
                      {{ assistant.user?.name || "Assistente" }}
                    </strong>
                    <button
                      mat-button
                      type="button"
                      *ngIf="user?.role === 'COORDENADOR'"
                      class="secondary-action"
                      (click)="selectAssistantFloor(assistant)"
                    >
                      <mat-icon>edit_location_alt</mat-icon>
                      {{ assistant.floor || assistant.allFloors ? "Alterar alocação" : "Definir alocação" }}
                    </button>
                  </div>
                  <div class="assistant-card-allocation">
                    <mat-icon aria-hidden="true">badge</mat-icon>
                    <span>Assistente da coordenação</span>
                  </div>
                  <div class="assistant-card-allocation">
                    <mat-icon aria-hidden="true">location_on</mat-icon>
                    <span>Alocação: {{ assistantFloorLabel(assistant) }}</span>
                  </div>
                </li>
              </ul>
              <mat-expansion-panel class="event-panel"
                ><mat-expansion-panel-header
                  ><mat-panel-title class="event-panel-title"><mat-icon aria-hidden="true">meeting_room</mat-icon>Alocação</mat-panel-title
                  ><mat-panel-description
                    >{{ dashboardSpaces.length }} espaços</mat-panel-description
                  ></mat-expansion-panel-header
                >
                <div class="space-list">
                  <p *ngIf="loadingDashboard" role="status" class="loading-status">
            <mat-spinner diameter="20" aria-hidden="true"></mat-spinner>
            Carregando dimensionamento…
          </p>
          <p *ngIf="dashboardLoadError" class="error" role="alert">Não foi possível abrir o painel do evento.</p>
                  <div class="material-list-item space-list-item" *ngFor="let s of dashboardSpaces">
                    <div class="space-item-copy">
                      <div class="space-title-row">
                        <strong><mat-icon aria-hidden="true">domain</mat-icon><span>{{ s.building || "não informado" }} - {{ s.floor || "não informado" }} - {{ s.name }} ({{ spaceTypeLabel(s.type) }})</span></strong>
                        <div class="space-item-summary">
                          <span>{{ s.assigned }} / {{ s.needed }} pessoas</span>
                          <b [class.good]="s.status === 'COMPLETE'">
                            {{ spaceAllocationStatusLabel(s.status) }}
                          </b>
                        </div>
                      </div>
                      <span class="space-assignee-row" *ngFor="let p of participantsAtSpace(s)">
                        <small class="space-assignees">{{ p.name }} · {{ p.function }}{{ p.arrivalTime ? " · Chegada " + formatBrazilianTime(p.arrivalTime) : "" }}<ng-container *ngIf="p.additionalTime && p.additionalPayAmount > 0"> · Tempo adicional (+{{ p.additionalPayAmount | currency: "BRL" }})</ng-container></small>
                        <button mat-button type="button" *ngIf="user?.role === 'COORDENADOR'" class="danger-icon space-unassign-button" [disabled]="unassigningAssignmentId === (p.assignmentId || p.userId)" [attr.aria-label]="'Desalocar ' + p.name" (pointerdown)="unassignOnPointerDown($event, p)" (click)="unassignOnClick($event, p)"><mat-icon>person_off</mat-icon><span>{{ unassigningAssignmentId === (p.assignmentId || p.userId) ? "Desalocando…" : "Desalocar" }}</span></button>
                      </span>
                    </div>
                  </div>
                  <p *ngIf="!loadingDashboard && !dashboardLoadError && !dashboardSpaces.length">
                    Cadastre os espaços para visualizar a alocação da equipe.
                  </p>
                </div></mat-expansion-panel
              >
              <mat-expansion-panel
                class="event-panel"
                id="crud-functions"
                [expanded]="expandedPanels.functions"
                (expandedChange)="expandedPanels.functions = $event"
                ><mat-expansion-panel-header
                  ><mat-panel-title class="event-panel-title"><mat-icon aria-hidden="true">badge</mat-icon>Funções</mat-panel-title
                  ><mat-panel-description
                    >{{ selected.functions?.length || 0 }} funções</mat-panel-description
                  ></mat-expansion-panel-header
                >
                 <div class="panel-content-actions" *ngIf="canManageSelectedEvent">
               <button mat-icon-button class="action-icon-button add-icon-action" type="button" aria-label="Adicionar função da equipe" matTooltip="Adicionar função da equipe" matTooltipPosition="above" (click)="addFunction()"><mat-icon>add</mat-icon></button>
             </div>
                <ul class="participant-list function-list">
                  <li class="material-list-item function-list-item" *ngFor="let fn of sortedTeamFunctions">
                    <form
                      class="function-edit-form"
                      *ngIf="editingFunctionId === fn.id"
                      (ngSubmit)="saveFunction(fn)"
                    >
                      <label
                        >Valor base no evento (R$)<input
                          name="edit-function-pay-{{ fn.id }}"
                          type="number"
                          min="0"
                          step="0.01"
                          [(ngModel)]="editingFunctionPay"
                          placeholder="Sem valor definido" /></label
                      ><button mat-button class="save-action" type="submit">Salvar valor</button
                      ><button
                        mat-button
                        class="cancel-action"
                        type="button"
                        (click)="cancelEditFunction()"
                      >Cancelar</button>
                    </form>
                    <ng-container *ngIf="editingFunctionId !== fn.id"
                      ><div class="function-item-copy">
                        <strong>{{ fn.name }}</strong>
                        <small>{{ spaceTypeLabel(fn.coordinatorFunction?.spaceType) }}</small>
                        <small *ngIf="!fn.active">· Inativa (mantida no histórico)</small>
                        <small *ngIf="fn.payAmount !== null && fn.payAmount !== undefined">
                          <mat-icon class="function-money-icon" aria-hidden="true">payments</mat-icon>
                          Base: {{ fn.payAmount | currency: "BRL" }}
                        </small>
                        <small *ngIf="fn.payAmount === null || fn.payAmount === undefined">· Valor base não informado</small>
                      </div>
                      <div
                        class="participant-actions"
                        *ngIf="canManageSelectedEvent"
                      >
                        <button
                          mat-icon-button
                          type="button"
                          aria-label="Editar valor do pagamento"
                          matTooltip="Editar valor do pagamento"
                          (click)="editFunction(fn)"
                        >
                          <mat-icon>edit</mat-icon></button
                        ><button
                          mat-icon-button
                          type="button"
                          class="danger-icon"
                          aria-label="Excluir função deste evento"
                          matTooltip="Excluir função deste evento"
                          (click)="deleteEventFunction(fn)"
                        >
                          <mat-icon>delete</mat-icon>
                        </button>
                      </div></ng-container
                    >
                  </li>
                </ul>
              </mat-expansion-panel>
            <mat-expansion-panel class="event-panel team-participant-list-panel">
              <mat-expansion-panel-header>
                <mat-panel-title class="event-panel-title">
                  <mat-icon aria-hidden="true">groups</mat-icon>Listagem
                </mat-panel-title>
                <mat-panel-description>
                  {{ selected.participations?.length || 0 }} membros
                </mat-panel-description>

              </mat-expansion-panel-header>
              <div class="panel-content-actions">
                  <button
                    mat-icon-button
                    type="button"
                    *ngIf="user?.role === 'COORDENADOR'"
                    class="action-icon-button edit-icon-action"
                    aria-label="Exportar lista da equipe para assinatura"
                    matTooltip="Exportar lista para assinatura"
                    matTooltipPosition="above"
                    (click)="exportTeamSignatureList()"
                  >
                    <mat-icon>print</mat-icon>
                  </button>
                </div>
            <div class="participant-list participant-expansion-list">
              <mat-expansion-panel
                class="participant-entry"
                *ngFor="let p of selected.participations"
                [expanded]="participantPanelExpanded[p.userId] || editingParticipantId === p.userId"
                (expandedChange)="participantPanelExpanded[p.userId] = $event"
              >
                <mat-expansion-panel-header class="participant-panel-header team-participant-header">
                  <mat-panel-title class="participant-panel-title">
                    <mat-icon aria-hidden="true">account_circle</mat-icon>
                    <span>{{ p.user?.name || "Membro da equipe" }}</span>
                    @if (p.rsvpConfirmedFor?.slice(0, 10) === selected.date?.slice(0, 10) && p.rsvpConfirmedFor) {
                      <span class="team-rsvp-status confirmed">Confirmado</span>
                    } @else if (p.rsvpSentFor?.slice(0, 10) === selected.date?.slice(0, 10) && p.rsvpSentFor) {
                      <span class="team-rsvp-status">Aguardando resposta</span>
                    }
                  </mat-panel-title>
                </mat-expansion-panel-header>
                <div
                    class="participant-header-actions panel-content-actions"
                    *ngIf="user?.role === 'COORDENADOR'"
                  >
                    <button
                      mat-icon-button
                      type="button"
                      class="action-icon-button assistant-icon-action"
                      [class.assistant-action-active]="isAssistant(p)"
                      [attr.aria-label]="isAssistant(p) ? 'Remover assistente' : 'Designar assistente'"
                      [matTooltip]="isAssistant(p) ? 'Remover assistente' : 'Designar assistente'"
                      matTooltipPosition="above"
                      (click)="toggleAssistant(p)"
                    >
                      <mat-icon>{{ isAssistant(p) ? "person_remove" : "person_add" }}</mat-icon>
                    </button>
                    <button
                      mat-icon-button
                      type="button"
                      class="action-icon-button edit-icon-action"
                      aria-label="Editar membro da equipe"
                      matTooltip="Editar membro da equipe"
                      matTooltipPosition="above"
                      (click)="editParticipant(p)"
                    >
                      <mat-icon>edit</mat-icon>
                    </button>
                    <button
                      mat-icon-button
                      type="button"
                      class="action-icon-button danger-icon"
                      aria-label="Remover membro da equipe do evento"
                      matTooltip="Remover membro da equipe do evento"
                      matTooltipPosition="above"
                      (click)="deleteParticipant(p)"
                    >
                      <mat-icon>delete</mat-icon>
                    </button>
                    <button
                      *ngIf="p.user?.deletionRequestedAt"
                      mat-icon-button
                      type="button"
                      class="action-icon-button danger-icon"
                      aria-label="Excluir dados solicitados pelo membro da equipe"
                      matTooltip="Excluir os dados solicitados pelo membro da equipe"
                      matTooltipPosition="above"
                      (click)="deleteParticipantData(p)"
                    >
                      <mat-icon>delete_forever</mat-icon>
                    </button>
                  </div>
                <form
                  class="participant-edit-form"
                  *ngIf="
                    editingParticipantId === p.userId &&
                    user?.role === 'COORDENADOR'
                  "
                  (ngSubmit)="saveParticipant(p)"
                >
                  <label
                    >Nome<input
                      name="edit-participant-name-{{ p.userId }}"
                      [(ngModel)]="editingParticipantName"
                      required /></label
                  ><label
                    >CPF<input
                      name="edit-participant-cpf-{{ p.userId }}"
                      type="text"
                      inputmode="numeric"
                      maxlength="14"
                      placeholder="000.000.000-00"
                      [ngModel]="formatBrazilianCpf(editingParticipantCpf)"
                      (ngModelChange)="editingParticipantCpf = cpfDigits($event)" /></label
                  ><label
                    >E-mail<input
                      name="edit-participant-email-{{ p.userId }}"
                      type="email"
                      [(ngModel)]="editingParticipantEmail"
                      required /></label
                  ><label
                    >WhatsApp<input
                      name="edit-participant-phone-{{ p.userId }}"
                      type="tel"
                      [(ngModel)]="editingParticipantPhone" /></label
                  ><label
                    >Tipo de chave Pix<select
                      name="edit-participant-pix-type-{{ p.userId }}"
                      [(ngModel)]="editingParticipantPixKeyType"
                    >
                      <option value="">Sem chave Pix</option>
                      <option value="CPF">CPF</option>
                      <option value="CNPJ">CNPJ</option>
                      <option value="EMAIL">E-mail</option>
                      <option value="TELEFONE">Telefone</option>
                      <option value="ALEATORIA">Aleatória</option>
                    </select></label
                  ><label
                    >Chave Pix<input
                      name="edit-participant-pix-key-{{ p.userId }}"
                      [(ngModel)]="editingParticipantPixKey" /></label
                  ><fieldset
                    class="assistant-floor-editor"
                    *ngIf="isAssistant(p)"
                  >
                    <legend>Andares de atuação</legend>
                    <mat-slide-toggle name="edit-participant-all-floors-{{ p.userId }}"
                        [ngModel]="editingParticipantAllFloors"
                        (ngModelChange)="editingParticipantAllFloors = $event">Todos os andares</mat-slide-toggle>
                    <label *ngFor="let floor of availableFloors">
                      <input
                        type="checkbox"
                        name="edit-participant-floor-{{ p.userId }}-{{ floor.id }}"
                        [checked]="editingParticipantFloorIds.includes(floor.id)"
                        [disabled]="editingParticipantAllFloors"
                        (change)="toggleEditingParticipantFloor(floor.id, $event)"
                      />
                      {{ floor.name }}
                    </label>
                  </fieldset
                  ><label *ngIf="!isAssistant(p)"
                    >Local, andar e espaço<select
                      class="hierarchy-name"
                      name="edit-participant-space-{{ p.userId }}"
                      [(ngModel)]="editingParticipantSpaceId"
                      (ngModelChange)="onParticipantSpaceChanged()"
                      required
                    >
                      <option
                        *ngFor="let space of assignableSpaces"
                        [value]="space.id"
                      >
                        {{ space.venue }} · {{ space.building }} ·
                        {{ space.floor }} · {{ space.name }} ({{ spaceTypeLabel(space.type) }})
                      </option>
                    </select></label
                  ><label *ngIf="!isAssistant(p)"
                    >Função<select
                      name="edit-participant-function-{{ p.userId }}"
                      [(ngModel)]="editingParticipantFunctionId"

                      required
                    >
                      <option value="" disabled>
                        Selecione uma função compatível
                      </option>
                      <option
                        *ngFor="let fn of functionsForSpace(editingParticipantSpaceId)"
                        [value]="fn.id"
                      >
                        {{ fn.name }}
                      </option>
                      <option
                        *ngIf="!functionsForSpace(editingParticipantSpaceId).length"
                        disabled
                      >
                        Nenhuma função compatível neste evento
                      </option>
                    </select></label
                  ><mat-slide-toggle
                    class="additional-time-field"
                    *ngIf="
                      !isAssistant(p) &&
                      spaceHasAdditionalTime(editingParticipantSpaceId)
                    "

                    name="edit-participant-additional-time-{{ p.userId }}"
                      [(ngModel)]="editingParticipantAdditionalTime">Receber adicional de tempo</mat-slide-toggle>
                  <label
                    *ngIf="
                      !isAssistant(p) &&
                      editingParticipantAdditionalTime &&
                      spaceHasAdditionalTime(editingParticipantSpaceId)
                    "
                  >
                    Valor adicional para este participante (R$)
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      name="edit-participant-additional-pay-{{ p.userId }}"
                      [(ngModel)]="editingParticipantAdditionalPayAmount"
                    />
                  </label>
                  <mat-card-actions class="participant-edit-actions" align="end">
                    <button class="quiet cancel-action" type="button" (click)="cancelEditParticipant()">
                      Cancelar
                    </button>
                    <button class="primary save-action" type="submit">Salvar</button>
                  </mat-card-actions>
                </form>
                <div
                  class="participant-body"
                  *ngIf="editingParticipantId !== p.userId"
                >
                  <div class="participant-info-grid">
                    <div class="participant-info-item" *ngIf="user?.role === 'COORDENADOR'">
                      <span><ng-container *ngTemplateOutlet="whatsappIcon" />WhatsApp</span>
                      <a
                        *ngIf="whatsappUrl(p.user?.phone) as whatsappLink"
                        class="whatsapp-contact-link"
                        [href]="whatsappLink"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {{ formatBrazilianPhone(p.user?.phone) }}
                      </a>
                      <strong *ngIf="!whatsappUrl(p.user?.phone)">Não informado</strong>
                    </div>
                    <div class="participant-info-item">
                      <span>Assistência</span>
                      <strong>{{ isAssistant(p) ? "Assistente da coordenação" : "Fiscal" }}</strong>
                    </div>
                  </div>
                  <section class="participant-allocation">
                    <div class="participant-allocation-copy">
                      <span>Alocação</span>
                      <strong class="hierarchy-name">{{ isAssistant(p) ? assistantFloorLabel(assistantFor(p)) : participantAssignmentLabel(p) }}</strong>
                      <small *ngIf="!isAssistant(p)">Função: {{ p.assignments?.[0]?.function?.name || "Não definida" }}</small>
                    </div>
                    <div class="participant-allocation-actions" *ngIf="canManageSelectedEvent">
                      <button
                        mat-icon-button
                        type="button"
                        *ngIf="isAssistant(p)"
                        class="action-icon-button edit-icon-action"
                        aria-label="Alterar unidade e andar do assistente"
                        matTooltip="Alterar unidade e andar"
                        matTooltipPosition="above"
                        (click)="editAssistantFloor(assistantFor(p))"
                      >
                        <mat-icon>edit_location_alt</mat-icon>
                      </button>
                      <button
                        mat-icon-button
                        type="button"
                        *ngIf="!isAssistant(p)"
                        class="action-icon-button add-icon-action"
                        [attr.aria-label]="p.assignments?.length ? 'Editar alocação' : 'Definir alocação'"
                        [matTooltip]="p.assignments?.length ? 'Editar alocação' : 'Definir alocação'"
                        matTooltipPosition="above"
                        (click)="addAssignment(p)"
                      >
                        <mat-icon>{{ p.assignments?.length ? "edit" : "person_add" }}</mat-icon>
                      </button>
                      <button
                        mat-icon-button
                        type="button"
                        *ngIf="!isAssistant(p) && p.assignments?.length"
                        class="action-icon-button danger-icon"
                        aria-label="Desalocar membro da equipe"
                        matTooltip="Desalocar membro da equipe"
                        matTooltipPosition="above"
                        (pointerdown)="unassignParticipantOnPointerDown($event, p)"
                        (click)="unassignParticipantOnClick($event, p)"
                      >
                        <mat-icon>person_off</mat-icon>
                      </button>
                    </div>
                  </section>
                  <div class="participant-operational-fields">
                    <div class="attendance-control" *ngIf="canManageSelectedEvent">
                      <span class="attendance-label">Presença</span>
                      <button
                        type="button"
                        class="attendance-toggle-button"
                        [class.is-on]="p.attendance === 'PRESENTE'"
                        [class.is-absent]="p.attendance === 'FALTOU'"
                        role="switch"
                        [attr.aria-checked]="p.attendance === 'PRESENTE'"
                        [attr.aria-label]="'Presença de ' + (p.user?.name || 'membro da equipe')"
                        (click)="toggleAttendance(p)"
                      >
                        <span class="attendance-toggle-track" aria-hidden="true">
                          <span></span>
                        </span>
                        <span class="attendance-toggle-label">{{
                          p.attendance === "PRESENTE"
                            ? "Presente"
                            : p.attendance === "FALTOU"
                              ? "Faltou"
                              : "Não registrada"
                        }}</span>
                      </button>
                      <button
                        class="attendance-reset"
                        type="button"
                        *ngIf="p.attendance && p.attendance !== 'NAO_REGISTRADO'"
                        [attr.aria-label]="'Limpar presença de ' + (p.user?.name || 'membro da equipe')"
                        matTooltip="Limpar registro de presença"
                        (click)="changeAttendance(p, 'NAO_REGISTRADO')"
                      >
                        <mat-icon aria-hidden="true">restart_alt</mat-icon>
                      </button>
                    </div>
                  </div>
                </div>
                <mat-card-actions
                  align="end"
                  class="participant-credentials-actions"
                  *ngIf="user?.role === 'COORDENADOR'"
                >
                  <button
                    mat-button
                    type="button"
                    *ngIf="isAssistant(p)"
                    (click)="retryCredentials(p)"
                  >
                    <mat-icon aria-hidden="true">lock_reset</mat-icon>
                    Redefinir senha
                  </button>
                </mat-card-actions>
              </mat-expansion-panel>
              <p *ngIf="!selected.participations?.length" class="muted">
                Nenhum membro da equipe neste evento.
              </p>
            </div>
            </mat-expansion-panel>
            </div>
            <section class="absent-section">
              <h4>Ausências</h4>
              <ul class="absent-list">
                <li class="material-list-item absent-list-item" *ngFor="let p of dashboard?.absent">
                  <div class="absent-item-copy">
                    <strong>{{ p.participant }}</strong>
                    <small>{{ p.event }} · {{ p.date ? (p.date | date: "dd/MM/yyyy" : "+0000") : "Data a definir" }}</small>
                    <small *ngFor="let a of p.assignments">{{ a.function }} · {{ a.space }}</small>
                  </div>
                </li>
              </ul>
              <p *ngIf="!dashboard?.absent?.length" class="muted">Nenhuma falta registrada.</p>
            </section></mat-expansion-panel
          >
          </ng-template>
          <mat-expansion-panel
            class="event-panel"
            id="crud-checklist"
            [expanded]="expandedPanels.checklist"
            (expandedChange)="expandedPanels.checklist = $event"
            ><mat-expansion-panel-header
              ><mat-panel-title class="event-panel-title"><mat-icon aria-hidden="true">checklist</mat-icon>Checklist</mat-panel-title
              ><mat-panel-description
                >{{ dashboard?.checklist?.checked || 0 }} de
                {{ dashboard?.checklist?.total || 0 }}
                conferidos</mat-panel-description
              ></mat-expansion-panel-header
            >
             <div class="panel-content-actions" *ngIf="canManageSelectedEvent">
               <button mat-icon-button class="action-icon-button add-icon-action" type="button" aria-label="Adicionar item ao checklist" matTooltip="Adicionar item ao checklist" matTooltipPosition="above" (click)="addItem()"><mat-icon>playlist_add</mat-icon></button>
             </div>
            <ul class="checklist checklist-list">
              <li class="material-list-item checklist-list-item" *ngFor="let i of selected.checklist">
                <form
                  class="checklist-edit"
                  *ngIf="editingChecklistId === i.id"
                  (ngSubmit)="saveChecklistItem(i)"
                >
                  <label
                    >Descrição<input
                      name="edit-check-desc-{{ i.id }}"
                      [(ngModel)]="editingChecklistDescription"
                      required /></label
                  ><label
                    >Quantidade<input
                      name="edit-check-qty-{{ i.id }}"
                      type="number"
                      min="1"
                      [(ngModel)]="editingChecklistQuantity"
                      required /></label
                  ><button mat-button class="save-action" type="submit">Salvar</button
                  ><button
                    mat-button
                    class="cancel-action"
                    type="button"
                    (click)="cancelChecklistEdit()"
                  >
                    Cancelar
                  </button>
                </form>
                <ng-container *ngIf="editingChecklistId !== i.id"
                  >
                  <mat-slide-toggle
                    [checked]="i.checked"
                    [disabled]="checklistSaving.has(i.id)"
                    (change)="$event.source.checked = i.checked; toggleItem(i)"
                  >
                    {{ i.description }} <small>× {{ i.quantity }}</small>
                  </mat-slide-toggle>
                  <div
                    class="participant-actions"
                    *ngIf="canManageSelectedEvent"
                  >
                    <button
                      mat-icon-button
                      type="button"
                      aria-label="Editar item"
                      matTooltip="Editar item"
                      matTooltipPosition="above"
                      (click)="editChecklistItem(i)"
                    >
                      <mat-icon>edit</mat-icon></button
                    ><button
                      mat-icon-button
                      type="button"
                      class="danger-icon"
                      aria-label="Excluir item"
                      matTooltip="Excluir item"
                      matTooltipPosition="above"
                      (click)="deleteChecklistItem(i)"
                    >
                      <mat-icon>delete</mat-icon>
                    </button>
                  </div></ng-container
                >
              </li>
            </ul>
            </mat-expansion-panel
          >
          </div>
        </section>
        <section
          class="scale-export"
          *ngIf="activeSection === 'operations' && selected"
          aria-label="Escala do evento"
        >
          <h1>{{ selected.name }}</h1>
          <p>
            <strong>Data de realização:</strong>
            {{
              selected.date ? (selected.date | date: "dd/MM/yyyy" : "+0000") : "A definir"
            }}
          </p>
          <p>
            <strong>Coordenador responsável:</strong>
            {{
              selected.coordinator?.name ||
                (user?.role === "COORDENADOR" ? user?.name : "Não informado")
            }}
          </p>
          <p>
            <strong>Sala de coordenação:</strong>
            {{ coordinatorRoomLabel() }}
          </p>
          <h2>Escala da equipe</h2>
          <section class="scale-venue" *ngFor="let venue of scaleVenues">
            <div class="scale-building" *ngFor="let building of venue.buildings">
              <table class="scale-table">
                <thead>
                  <tr class="scale-group-row">
                    <th colspan="3">Unidade: <span class="hierarchy-name">{{ venue.name }}</span></th>
                  </tr>
                  <tr class="scale-group-row">
                    <th colspan="3">Prédio: <span class="hierarchy-name">{{ building.name }}</span></th>
                  </tr>
                  <tr class="scale-column-row">
                    <th scope="col">Andar</th>
                    <th scope="col">Ambiente</th>
                    <th scope="col">Membro da equipe</th>
                  </tr>
                </thead>
                <tbody>
                  <ng-container *ngFor="let floor of building.floors">
                    <tr *ngFor="let space of floor.spaces">
                      <td class="hierarchy-name">{{ floor.name }}</td>
                      <td class="hierarchy-name">{{ scaleSpaceLabel(space) }}</td>
                      <td>{{ space.participants.length ? space.participants.join(" | ") : "Sem membro da equipe alocado" }}</td>
                    </tr>
                    <tr *ngIf="!floor.spaces.length" class="scale-empty-row">
                      <td>{{ floor.name }}</td>
                      <td colspan="2">Nenhum ambiente cadastrado neste andar.</td>
                    </tr>
                  </ng-container>
                  <tr *ngIf="!building.floors.length" class="scale-empty-row">
                    <td colspan="3">Nenhum andar cadastrado neste prédio.</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </section>
        <p class="error" *ngIf="error" role="alert">{{ error }}</p>
      </section>
    </div>
  </main>
  }`,
})
export class AppComponent {
  private http = inject(HttpClient);
  private changeDetector = inject(ChangeDetectorRef);
  private readonly feedback = inject(FeedbackService);
  readonly api = ["localhost", "127.0.0.1"].includes(location.hostname)
    ? `${location.protocol}//${location.hostname}:3000/api/v1`
    : "/api/v1";
  readonly rsvpCode = new URLSearchParams(location.hash.slice(1)).get("presenca");
  readonly invitationCode = new URLSearchParams(location.hash.slice(1)).get("convite");
  token = localStorage.getItem("token") || "";
  email = "";
  masterLoginEmail = "";
  masterCredentialEmail = "";
  masterCredentialName = "";
  masterCurrentPassword = "";
  password = "";
  showLoginPassword = false;
  showNewPassword = false;
  showConfirmPassword = false;
  error = "";
  mobileMenuOpen = false;
  user: any = null;
  events: any[] = [];
  participantRoster: any[] = [];
  participantDirectory: DirectoryParticipant[] = [];
  loadingParticipantDirectory = false;
  directoryLoadError = false;
  sendingParticipantInvitation = false;
  participantRosterSearch = "";
  loadingParticipantRoster = false;
  rosterLoadError = false;
  registrationRequests: any[] = [];
  loadingRegistrationRequests = false;
  registrationLoadError = false;
  registrationRequestsPanelExpanded = true;
  coordinatorFunctions: any[] = [];
  loadingCoordinatorFunctions = false;
  functionsLoadError = false;
  newCoordinatorFunctionName = "";
  newCoordinatorFunctionSpaceType = "SALA";
  rosterPanelExpanded: Record<string, boolean> = {};
  editingRosterParticipantId: string | null = null;
  editingRosterParticipantName = "";
  editingRosterParticipantCpf = "";
  editingRosterParticipantEmail = "";
  editingRosterParticipantPhone = "";
  editingRosterParticipantPixKey = "";
  editingRosterParticipantPixKeyType = "";
  paymentSaving: Record<string, boolean> = {};
  rpaTemplate: RpaTemplateConfig = { ...DEFAULT_RPA_TEMPLATE };
  rpaTemplateLoading = false;
  rpaTemplateSaving = false;
  selected: any = null;
  dashboard: any = null;
  personal: any = null;
  coordinatorAbsences: any[] = [];
  profile: any = null;
  boardAccounts: BoardAccount[] = [];
  loadingBoardAccounts = false;
  boardAccountsLoadError = false;
  boardReports: BoardEventReport[] = [];
  loadingBoardReports = false;
  boardReportsLoadError = false;
  masterCoordinators: any[] = [];
  loadingMasterCoordinators = false;
  masterCoordinatorsLoadError = false;
  masterLogs: any[] = [];
  loadingMasterLogs = false;
  masterLogsLoadError = false;
  masterFees: Record<string, number | null> = {};
  coordinatorSubscription: any = null;
  subscriptionBlocked: boolean | null = null;
  profileDraft: any = { name: "", phone: "", pixKey: "", pixKeyType: "", participantRegistrationFormUrl: "", participantRegistrationSheetUrl: "", participantRegistrationFormEditUrl: "" };
  googleFormsConnecting = false;
  private googleFormsPopup: Window | null = null;
  showPixOnboarding = false;
  forcePasswordChange = false;
  newPassword = "";
  confirmPassword = "";
  savingMailbag = false;
  editingMailbagCheckId: string | null = null;
  mailbagCheckDraft: any = {};
  showCreate = false;
  editingEventId: string | null = null;
  eventName = "";
  organizer = "";
  organizerNames: string[] = [];
  organizerLoadFailed = false;

  loadOrganizers() {
    this.organizerNames = [];
    this.organizerLoadFailed = false;
    const token = this.token;
    this.http.get<string[]>(`${this.api}/events/organizers`, { headers: this.headers() }).subscribe({
      next: names => {
        if (this.token === token) this.organizerNames = names;
      },
      error: () => this.organizerLoadFailed = true,
    });
  }

  get matchingOrganizers() {
    const normalize = (value: string) =>
      value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const query = normalize(this.organizer.trim());
    return this.organizerNames.filter(name => normalize(name).includes(query));
  }

  date: Date | null = null;
  additionalExamDays: { date: Date | null; schedule: ReturnType<AppComponent["normalizeEventScheduleDetails"]> }[] = [];
  scheduleDetails: any = {
    description: "",
    morning: {
      examType: "",
      coordinatorArrival: "",
      teamArrival: "",
      venueCheck: "",
      gatesOpen: "",
      gatesClose: "",
      examStart: "",
      exitWithoutQuestionBooklet: "",
      exitWithQuestionBooklet: "",
      examEndWithoutExtraTime: "",
      examEndWithExtraTime: "",
    },
    afternoon: {
      examType: "",
      coordinatorArrival: "",
      teamArrival: "",
      venueCheck: "",
      gatesOpen: "",
      gatesClose: "",
      examStart: "",
      exitWithoutQuestionBooklet: "",
      exitWithQuestionBooklet: "",
      examEndWithoutExtraTime: "",
      examEndWithExtraTime: "",
    },
  };
  entryTime = "";
  exitNormal = "";
  exitExtra = "";
  teamArrival = "";
  teamDeparture = "";
  venueContact = "";
  venueWhatsapp = "";
  paymentDate: Date | null = null;
  onlineTraining = false;
  trainingLink = "";
  newItem = "";
  quantity = 1;
  showParticipantForm = false;
  showVenueForm = false;
  participantName = "";
  participantEmail = "";
  participantSpaceId = "";
  participantFunctionId = "";
  participantArrivalTime = "";
  newFunctionName = "";
  newFunctionPay: number | null = null;
  venueName = "";
  venueAddress = "";
  venueNotes = "";
  floorNames: Record<string, string> = {};
  spaceNames: Record<string, string> = {};
  spaceTypes: Record<string, string> = {};
  spaceStaff: Record<string, number> = {};
  editingParticipantId: string | null = null;
  participantPanelExpanded: Record<string, boolean> = {};
  editingParticipantName = "";
  editingParticipantCpf = "";
  editingParticipantEmail = "";
  editingParticipantPhone = "";
  editingParticipantPixKey = "";
  editingParticipantPixKeyType = "";
  editingParticipantSpaceId = "";
  editingParticipantFunctionId = "";
  editingParticipantAdditionalTime = false;
  editingParticipantAdditionalPayAmount: number | null = null;
  editingParticipantFloorIds: string[] = [];
  editingParticipantAllFloors = false;
  readonly allFloorsOption = "__ALL_FLOORS__";
  editingParticipantArrivalTime = "";
  editingVenueId: string | null = null;
  editingVenueName = "";
  editingVenueAddress = "";
  editingVenueNotes = "";
  editingBuildingId: string | null = null;
  editingBuildingName = "";
  editingFloorId: string | null = null;
  editingFloorName = "";
  editingFloorCode = "";
  editingSpaceId: string | null = null;
  editingSpaceName = "";
  editingSpaceType = "SALA";
  editingSpaceStaff = 0;
  editingSpaceCapacity = 0;
  editingSpaceHasAdditionalTime = false;
  editingSpaceParticipantId = "";
  editingFunctionId: string | null = null;
  editingFunctionPay: number | null = null;
  editingChecklistId: string | null = null;
  editingChecklistDescription = "";
  editingChecklistQuantity = 1;
  assignmentDrafts: Record<string, any> = {};
  unassigningAssignmentId: string | null = null;
  selectedAssignmentUserId: string | null = null;
  activeSection:
    | "dashboard"
    | "events"
    | "operations"
    | "profile"
    | "payments"
    | "participants"
    | "functions"
    | "admin"
    | "master-coordinators"
    | "master-logs"
    | "master-board-members"
    | "board-report" = "dashboard";
  loadingEvents = false;
  eventLoadError = false;
  loadingDashboard = false;
  dashboardLoadError = false;
  pendingCrudSection:
    | "structure"
    | "participants"
    | "mailbags"
    | "checklist"
    | "notices"
    | null = null;
  expandedPanels = {
    structure: false,
    participants: false,
    functions: false,
    mailbags: false,
    checklist: false,
    notices: false,
  };
  private handleGoogleFormsOAuthMessage = (event: MessageEvent) => {
    if (
      event.origin !== window.location.origin ||
      event.source !== this.googleFormsPopup ||
      event.data?.type !== "google-forms-oauth"
    )
      return;
    this.googleFormsPopup?.close();
    this.googleFormsPopup = null;
    if (event.data.success) {
      this.successAlert(
        "Conta Google conectada",
        event.data.message ||
          "As respostas serão sincronizadas automaticamente.",
      );
      this.loadOwnProfile();
    } else {
      this.showError(
        null,
        event.data.message || "Não foi possível conectar a conta Google.",
      );
    }
  };
  constructor() {
    if (this.invitationCode !== null || this.rsvpCode !== null) return;
    interval(30_000).pipe(
      exhaustMap(() => this.checkTeamRsvp()),
      takeUntilDestroyed(),
    ).subscribe();
    window.addEventListener("message", this.handleGoogleFormsOAuthMessage);
    const savedUser = localStorage.getItem("user");
    if (this.token && savedUser) {
      try {
        this.user = JSON.parse(savedUser);
        this.forcePasswordChange = !!this.user?.mustChangePassword;
        if (this.user?.role === "MASTER") this.activeSection = "admin";
        if (this.user?.role === "RESPONSAVEL_BANCA") this.activeSection = "board-report";
        if (!this.forcePasswordChange) this.load();
      } catch {
        this.logout();
      }
    } else if (this.token) {
      this.logout();
    }
  }
  private checkTeamRsvp() {
    const event = this.selected;
    if (!event || this.activeSection !== "operations" || !this.expandedPanels.participants || document.hidden) return EMPTY;
    return this.http.get<{ id: string; rsvpSentFor: string | null; rsvpConfirmedFor: string | null }[]>(
      `${this.api}/event-rsvps/${event.id}/team`, { headers: this.headers() },
    ).pipe(
      tap((statuses) => {
        if (this.selected !== event) return;
        const members = new Map<string, any>(event.participations.map((member: any) => [member.id, member]));
        if (statuses.length !== members.size || statuses.some((status) => {
          const member = members.get(status.id);
          return !member || (member.rsvpSentFor ?? null) !== status.rsvpSentFor ||
            (member.rsvpConfirmedFor ?? null) !== status.rsvpConfirmedFor;
        })) this.refreshSelectedEvent();
      }),
      catchError(() => EMPTY),
    );
  }
  private get todayKey() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  }
  private sortEventsByDate(events: any[]) {
    return [...events].sort((first, second) => {
      const firstDate = first?.date ? String(first.date).slice(0, 10) : "9999-12-31";
      const secondDate = second?.date ? String(second.date).slice(0, 10) : "9999-12-31";
      return (
        firstDate.localeCompare(secondDate) ||
        String(first?.name || "").localeCompare(String(second?.name || ""), "pt-BR", {
          sensitivity: "base",
        })
      );
    });
  }
  private reconcileArrayById(current: any[], incoming: any[]) {
    const existingById = new Map(
      current
        .filter((item) => item && typeof item === "object" && item.id != null)
        .map((item) => [item.id, item]),
    );
    return incoming.map((item) => {
      if (!item || typeof item !== "object" || item.id == null) return item;
      const existing = existingById.get(item.id);
      if (!existing) return item;
      this.reconcileObjectInPlace(existing, item);
      return existing;
    });
  }
  private reconcileObjectInPlace(target: any, source: any) {
    for (const [key, value] of Object.entries(source)) {
      const current = target[key];
      if (Array.isArray(value)) {
        target[key] = this.reconcileArrayById(
          Array.isArray(current) ? current : [],
          value,
        );
      } else if (
        value &&
        typeof value === "object" &&
        !(value instanceof Date)
      ) {
        if (current && typeof current === "object" && !Array.isArray(current))
          this.reconcileObjectInPlace(current, value);
        else target[key] = value;
      } else {
        target[key] = value;
      }
    }
  }
  private reconcileEvents(events: any[]) {
    this.events = this.reconcileArrayById(
      this.events,
      this.sortEventsByDate(Array.isArray(events) ? events : []),
    );
    const selected = this.selected;
    if (!selected) return;
    const updatedSelected = this.events.find(
      (event) => event.id === selected.id,
    );
    if (!updatedSelected) return;
    if (updatedSelected !== selected) {
      this.reconcileObjectInPlace(selected, updatedSelected);
      this.events = this.events.map((event) =>
        event.id === selected.id ? selected : event,
      );
    }
    this.selected = selected;
  }
  get examScheduleDrafts() {
    return [{ date: this.date, schedule: this.scheduleDetails }, ...this.additionalExamDays];
  }
  addExamDay() {
    this.additionalExamDays.push({ date: null, schedule: this.normalizeEventScheduleDetails() });
  }
  removeExamDay(index: number) {
    if (index > 0) {
      this.additionalExamDays.splice(index - 1, 1);
      return;
    }
    const first = this.additionalExamDays.shift();
    if (!first) return;
    this.date = first.date;
    this.scheduleDetails = { ...first.schedule, description: this.scheduleDetails.description };
  }
  eventExamDays(event: any) {
    if (!event.scheduleDetails) return [];
    return [{ ...event.scheduleDetails, date: event.date }, ...(event.scheduleDetails.additionalDays ?? [])];
  }
  eventShiftTimes(
    schedule: any,
    shiftName: "morning" | "afternoon",
  ) {
    const shift = this.normalizeEventScheduleDetails(schedule)[shiftName];
    return [
      { label: "Chegada dos Coordenadores", time: shift?.coordinatorArrival },
      { label: "Chegada da Equipe", time: shift?.teamArrival },
      { label: "Conferência e Organização Final do Local", time: shift?.venueCheck },
      { label: "Abertura dos Portões", time: shift?.gatesOpen },
      { label: "Fechamento dos Portões", time: shift?.gatesClose },
      { label: "Início da Prova", time: shift?.examStart },
      {
        label: "Saída sem o Caderno de Questões",
        time: shift?.exitWithoutQuestionBooklet,
      },
      {
        label: "Saída com o Caderno de Questões",
        time: shift?.exitWithQuestionBooklet,
      },
      {
        label: "Término sem Tempo Adicional",
        time: shift?.examEndWithoutExtraTime,
      },
      {
        label: "Término com Tempo Adicional",
        time: shift?.examEndWithExtraTime,
      },
    ].filter((row) => !!row.time?.trim());
  }
  formatBrazilianTime(time: string | null | undefined): string {
    if (!time) return "";
    return time.replace(/^(\d{1,2}):(\d{2})(?::\d{2})?$/, "$1h$2");
  }
  formatBrazilianDateTime(value: string | Date): string {
    const date = value instanceof Date ? value : new Date(value);
    const time = date.toLocaleTimeString("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    return `${date.toLocaleDateString("pt-BR")} às ${this.formatBrazilianTime(time)}`;
  }
  get personalEvents() {
    return this.sortEventsByDate(this.personal?.events || []);
  }
  get canOpenOperations() {
    if (this.user?.role === "RESPONSAVEL_BANCA") return false;
    return (
      this.user?.role === "COORDENADOR" ||
      this.events.some((e) =>
        (e.assistants || []).some((a: any) => a.userId === this.user?.id),
      )
    );
  }
  get coordinatorAccessRestricted() {
    return this.user?.role === "COORDENADOR" && this.subscriptionBlocked === true;
  }
  get activeFunctions() {
    return (this.selected?.functions || []).filter((f: any) => f.active);
  }
  functionsForSpace(spaceId: string) {
    const space = this.assignableSpaces.find(
      (entry: any) => entry.id === spaceId,
    );
    if (!space) return [];
    return this.activeFunctions.filter(
      (fn: any) => fn.coordinatorFunction?.spaceType === space.type,
    );
  }
  spaceHasAdditionalTime(spaceId: string): boolean {
    const space = this.assignableSpaces.find(
      (entry: any) => entry.id === spaceId,
    );
    return (
      space?.type === "SALA" &&
      space.hasAdditionalTime === true
    );
  }
  onParticipantSpaceChanged() {
    this.editingParticipantAdditionalTime = false;
    this.editingParticipantAdditionalPayAmount = null;
    const compatibleFunctions = this.functionsForSpace(
      this.editingParticipantSpaceId,
    );
    if (
      !compatibleFunctions.some(
        (fn: any) => fn.id === this.editingParticipantFunctionId,
      )
    ) {
      this.editingParticipantFunctionId = "";
    }
  }
  get sortedTeamFunctions() {
    return [...(this.selected?.functions || [])].sort((first: any, second: any) =>
      String(first?.name || "").localeCompare(
        String(second?.name || ""),
        "pt-BR",
        { sensitivity: "base" },
      ),
    );
  }
  get sortedCoordinatorFunctions() {
    return [...this.coordinatorFunctions].sort((first: any, second: any) =>
      String(first?.name || "").localeCompare(
        String(second?.name || ""),
        "pt-BR",
        { sensitivity: "base" },
      ),
    );
  }
  get sortedMasterCoordinators() {
    return [...this.masterCoordinators].sort((first, second) =>
      first.name.localeCompare(second.name, "pt-BR", { sensitivity: "base" }),
    );
  }
  get upcomingEvents() {
    return this.events.filter(
      (e) => e.date && String(e.date).slice(0, 10) >= this.todayKey,
    );
  }
  get completedEvents() {
    return this.events.filter(
      (e) => e.date && String(e.date).slice(0, 10) < this.todayKey,
    );
  }
  get eventsWithoutDate() {
    return this.events.filter((e) => !e.date);
  }
  private normalizeRpaTemplate(
    template: Partial<RpaTemplateConfig> | null | undefined,
  ): RpaTemplateConfig {
    return {
      title:
        typeof template?.title === "string"
          ? template.title
          : DEFAULT_RPA_TEMPLATE.title,
      firstStatement:
        typeof template?.firstStatement === "string"
          ? template.firstStatement
          : DEFAULT_RPA_TEMPLATE.firstStatement,
      firstSignature:
        typeof template?.firstSignature === "string"
          ? template.firstSignature
          : DEFAULT_RPA_TEMPLATE.firstSignature,
      secondStatement:
        typeof template?.secondStatement === "string"
          ? template.secondStatement
          : DEFAULT_RPA_TEMPLATE.secondStatement,
      secondSignature:
        typeof template?.secondSignature === "string"
          ? template.secondSignature
          : DEFAULT_RPA_TEMPLATE.secondSignature,
    };
  }
  loadRpaTemplate() {
    this.rpaTemplateLoading = true;
    this.http
      .get<{ rpaTemplate: Partial<RpaTemplateConfig> | null }>(
        `${this.api}/users/me/rpa-template`,
        { headers: this.headers() },
      )
      .subscribe({
        next: (response) => {
          this.rpaTemplate = this.normalizeRpaTemplate(response.rpaTemplate);
          this.rpaTemplateLoading = false;
        },
        error: (e) => {
          this.rpaTemplateLoading = false;
          this.showError(e, "Não foi possível carregar o modelo do RPA.");
        },
      });
  }
  saveRpaTemplate() {
    this.rpaTemplateSaving = true;
    this.http
      .put<{ rpaTemplate: Partial<RpaTemplateConfig> }>(
        `${this.api}/users/me/rpa-template`,
        this.rpaTemplate,
        { headers: this.headers() },
      )
      .subscribe({
        next: (response) => {
          this.rpaTemplate = this.normalizeRpaTemplate(response.rpaTemplate);
          this.rpaTemplateSaving = false;
          this.successAlert(
            "Modelo salvo",
            "O modelo do RPA será usado nas próximas impressões.",
          );
        },
        error: (e) => {
          this.rpaTemplateSaving = false;
          this.showError(e, "Não foi possível salvar o modelo do RPA.");
        },
      });
  }
  restoreDefaultRpaTemplate() {
    this.rpaTemplate = { ...DEFAULT_RPA_TEMPLATE };
    this.saveRpaTemplate();
  }
  get paymentEvents() {
    return this.user?.role === "COORDENADOR"
      ? this.events.filter((event) => Array.isArray(event.participations))
      : [];
  }
  private participantPaymentFunction(event: any, participant: any) {
    const assignment = participant?.assignments?.[0];
    if (assignment?.function) return assignment.function;
    const isAssistant = (event?.assistants || []).some(
      (assistant: any) => assistant.userId === participant?.userId,
    );
    if (!isAssistant) return null;
    const floorFunctions = (event?.functions || []).filter(
      (fn: any) => fn.coordinatorFunction?.spaceType === "ANDAR",
    );
    const normalize = (value: unknown) =>
      String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLocaleLowerCase("pt-BR");
    const assistantFunction = floorFunctions.find((fn: any) =>
      [fn.name, fn.coordinatorFunction?.name].some((name) =>
        normalize(name).includes("assistente da coordenacao"),
      ),
    );
    return assistantFunction || (floorFunctions.length === 1 ? floorFunctions[0] : null);
  }
  participantPaymentFunctionName(event: any, participant: any): string {
    return (
      this.participantPaymentFunction(event, participant)?.name ||
      "Função não definida"
    );
  }
  participantPaymentAmount(event: any, participant: any): number | null {
    const paymentFunction = this.participantPaymentFunction(event, participant);
    const rawAmount = paymentFunction?.payAmount;
    if (rawAmount === null || rawAmount === undefined || rawAmount === "")
      return null;
    const amount = Number(rawAmount);
    if (!Number.isFinite(amount) || amount < 0) return null;
    return amount + this.participantAdditionalPayAmount(participant);
  }
  participantAdditionalPayAmount(participant: any): number {
    const assignment = participant?.assignments?.[0];
    if (!assignment?.additionalTime) return 0;
    const rawAdditional = assignment?.additionalPayAmount;
    if (
      rawAdditional === null ||
      rawAdditional === undefined ||
      rawAdditional === ""
    )
      return 0;
    const amount = Number(rawAdditional);
    return Number.isFinite(amount) && amount >= 0 ? amount : 0;
  }
  paymentSummary(event: any) {
    const participants = event?.participations || [];
    let due = 0;
    let paid = 0;
    let paidCount = 0;
    let pendingCount = 0;
    let unknownCount = 0;
    for (const participant of participants) {
      const amount = this.participantPaymentAmount(event, participant);
      if (amount === null) unknownCount++;
      else {
        due += amount;
        if (participant.paymentDone) paid += amount;
      }
      if (participant.paymentDone) paidCount++;
      else pendingCount++;
    }
    return { due, paid, open: Math.max(due - paid, 0), paidCount, pendingCount, unknownCount };
  }
  private renderRpaTemplateText(
    text: string,
    values: Record<string, string>,
    singleLine = false,
  ): string {
    let rendered = this.escapePopupHtml(text);
    for (const [key, value] of Object.entries(values))
      rendered = rendered.replaceAll(
        `{{${key}}}`,
        this.escapePopupHtml(value),
      );
    return singleLine ? rendered.replace(/\r?\n/g, " ") : rendered.replace(/\r?\n/g, "<br>");
  }
  private participantRpaMarkup(event: any, participant: any): string | null {
    const total = this.participantPaymentAmount(event, participant);
    if (total === null) return null;
    const assignment = participant.assignments?.[0];
    const paymentFunction = this.participantPaymentFunction(event, participant);
    const assistant = (event.assistants || []).find(
      (entry: any) => entry.userId === participant?.userId,
    );
    const space = assignment?.space;
    const baseAmount = Number(paymentFunction?.payAmount);
    const additionalAmount = this.participantAdditionalPayAmount(participant);
    const currency = (amount: number) =>
      new Intl.NumberFormat("pt-BR", {
        style: "currency",
        currency: "BRL",
      }).format(amount);
    const eventDate = event.date
      ? new Date(event.date).toLocaleDateString("pt-BR", { timeZone: "UTC" })
      : "Não informada";
    const location = space
      ? [
          space.floor?.venue?.name,
          space.floor?.building?.name,
          space.floor?.name,
          space.name,
        ]
          .filter(Boolean)
          .join(" · ")
      : assistant
        ? this.assistantFloorLabel(assistant)
        : "";
    const participantName =
      participant.user?.name || "Participante sem nome";
    const functionName =
      paymentFunction?.name || "Função não definida";
    const coordinatorName =
      event.coordinator?.name || this.user?.name || "Não informado";
    const paymentStatus = participant.paymentDone
      ? "PAGAMENTO CONFIRMADO"
      : "PAGAMENTO PENDENTE";
    const templateValues = {
      nome: participantName,
      cpf: this.formatBrazilianCpf(participant.user?.cpf) || "Não informado",
      evento: event.name || "Evento",
      data_evento: eventDate,
      funcao: functionName,
      ambiente: location || "Não informado",
      valor_base: currency(baseAmount),
      adicional: currency(additionalAmount),
      valor_total: currency(total),
      status: paymentStatus,
    };
    const template = this.normalizeRpaTemplate(this.rpaTemplate);
    return `<article class="rpa-document">
          <h1>${this.renderRpaTemplateText(template.title, templateValues, true)}</h1>
          <p class="subtitle">RPA · ${this.escapePopupHtml(event.name || "Evento")}</p>
          <p class="status">${paymentStatus}</p>
          <section class="section">
            <h2>Prestador(a) do serviço</h2>
            <div class="details">
              <p><strong>Nome:</strong> ${this.escapePopupHtml(participantName)}</p>
              <p><strong>CPF:</strong> ${this.escapePopupHtml(this.formatBrazilianCpf(participant.user?.cpf) || "Não informado")}</p>
              <p><strong>E-mail:</strong> ${this.escapePopupHtml(participant.user?.email || "Não informado")}</p>
              <p><strong>Contratante:</strong> ${this.escapePopupHtml(coordinatorName)}</p>
            </div>
          </section>
          <section class="section">
            <h2>Identificação do serviço</h2>
            <div class="details">
              <p><strong>Evento:</strong> ${this.escapePopupHtml(event.name || "Não informado")}</p>
              <p><strong>Data do evento:</strong> ${this.escapePopupHtml(eventDate)}</p>
              <p><strong>Função:</strong> ${this.escapePopupHtml(functionName)}</p>
              <p><strong>Ambiente:</strong> ${this.escapePopupHtml(location || "Não informado")}</p>
            </div>
          </section>
          <table>
            <thead><tr><th>Discriminação do pagamento</th><th class="amount">Valor</th></tr></thead>
            <tbody>
              <tr><td>Serviço de ${this.escapePopupHtml(functionName)}</td><td class="amount">${currency(baseAmount)}</td></tr>
              ${additionalAmount > 0 ? `<tr><td>Adicional por tempo adicional</td><td class="amount">${currency(additionalAmount)}</td></tr>` : ""}
            </tbody>
            <tfoot><tr><th>Total bruto</th><td class="amount">${currency(total)}</td></tr></tfoot>
          </table>
          <p class="statement">${this.renderRpaTemplateText(template.firstStatement, templateValues)}</p>
          <div class="signature">${this.renderRpaTemplateText(template.firstSignature, templateValues)}</div>
          <p class="statement">${this.renderRpaTemplateText(template.secondStatement, templateValues)}</p>
          <div class="signature">${this.renderRpaTemplateText(template.secondSignature, templateValues)}</div>
          <p class="note">Emitido em ${this.escapePopupHtml(new Date().toLocaleDateString("pt-BR"))}.</p>
        </article>`;
  }
  private printRpaDocuments(title: string, documents: string[]) {
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      this.showError(
        null,
        "Não foi possível abrir os RPAs. Permita pop-ups para este site e tente novamente.",
      );
      return;
    }
    const html = `<!doctype html>
      <html lang="pt-BR">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>${this.escapePopupHtml(title)}</title>
          <style>
            @page { size: A4 portrait; margin: 18mm; }
            * { box-sizing: border-box; }
            body { color: #172b4d; font: 13px Arial, sans-serif; margin: 0; }
            h1 { font-size: 21px; margin: 0 0 6px; text-align: center; }
            .subtitle { color: #526179; margin: 0 0 22px; text-align: center; }
            .status { border: 1px solid #94a3b8; font-size: 11px; font-weight: 700; margin: 0 auto 20px; padding: 8px; text-align: center; width: max-content; }
            .section { border: 1px solid #cbd5e1; margin: 0 0 14px; padding: 12px; }
            .section h2 { font-size: 12px; margin: 0 0 10px; text-transform: uppercase; }
            .details { display: grid; gap: 8px 18px; grid-template-columns: 1fr 1fr; }
            .details p { margin: 0; overflow-wrap: anywhere; }
            table { border-collapse: collapse; width: 100%; }
            th, td { border: 1px solid #94a3b8; padding: 10px; text-align: left; }
            th { background: #eef2f7; }
            td.amount, tfoot td { text-align: right; white-space: nowrap; }
            tfoot th, tfoot td { background: #eef2f7; font-weight: 700; }
            .statement { line-height: 1.6; margin: 22px 0 30px; }
            .signature { border-top: 1px solid #475569; margin: 42px auto 28px; max-width: 80%; padding-top: 8px; text-align: center; }
            .note { color: #526179; font-size: 10px; line-height: 1.5; margin-top: 24px; }
            .rpa-document { break-after: page; page-break-after: always; }
            .rpa-document:last-child { break-after: auto; page-break-after: auto; }
            .section, table, .signature { break-inside: avoid; page-break-inside: avoid; }
            @media screen {
              body { margin: 20px auto; max-width: 180mm; }
              .rpa-document + .rpa-document { margin-top: 36px; }
            }
          </style>
        </head>
        <body>${documents.join("")}</body>
      </html>`;
    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    window.setTimeout(() => {
      if (!printWindow.closed) printWindow.print();
    }, 250);
  }
  participantsWithRpaAmount(event: any): any[] {
    return (event?.participations || []).filter(
      (participant: any) =>
        this.participantPaymentAmount(event, participant) !== null,
    );
  }
  private paymentEventFromButton(clickEvent: MouseEvent): any | null {
    const button = clickEvent.currentTarget;
    if (!(button instanceof HTMLButtonElement)) return null;
    return (
      this.paymentEvents.find((event) => event.id === button.dataset.eventId) ||
      null
    );
  }
  printEventRpasFromButton(clickEvent: MouseEvent) {
    const event = this.paymentEventFromButton(clickEvent);
    if (!event) {
      this.showError(null, "Não foi possível identificar o evento para impressão.");
      return;
    }
    this.printEventRpas(event);
  }
  printParticipantRpaFromButton(clickEvent: MouseEvent) {
    const button = clickEvent.currentTarget;
    const event = this.paymentEventFromButton(clickEvent);
    const participantIndex =
      button instanceof HTMLButtonElement
        ? Number(button.dataset.participantIndex)
        : Number.NaN;
    const participant = Number.isInteger(participantIndex)
      ? event?.participations?.[participantIndex]
      : null;
    if (!event || !participant) {
      this.showError(
        null,
        "Não foi possível identificar o participante para gerar o RPA.",
      );
      return;
    }
    this.printParticipantRpa(event, participant);
  }
  printParticipantRpa(event: any, participant: any) {
    const document = this.participantRpaMarkup(event, participant);
    if (!document) {
      this.showError(
        null,
        "Defina o valor base da função antes de gerar o RPA.",
      );
      return;
    }
    this.printRpaDocuments(
      `RPA - ${participant.user?.name || "Participante"}`,
      [document],
    );
  }
  printEventRpas(event: any) {
    const participants = this.participantsWithRpaAmount(event);
    if (!participants.length) {
      this.showError(
        null,
        "Nenhum participante tem valor definido para gerar o RPA.",
      );
      return;
    }
    this.printRpaDocuments(
      `RPAs - ${event.name || "Evento"}`,
      participants
        .map((participant) => this.participantRpaMarkup(event, participant))
        .filter((document): document is string => document !== null),
    );
  }
  get paymentTotals() {
    const totals = this.paymentEvents.reduce(
      (total, event) => {
        const summary = this.paymentSummary(event);
        total.due += summary.due;
        total.paid += summary.paid;
        total.paidCount += summary.paidCount;
        total.pendingCount += summary.pendingCount;
        total.unknownCount += summary.unknownCount;
        return total;
      },
      { due: 0, paid: 0, open: 0, paidCount: 0, pendingCount: 0, unknownCount: 0 },
    );
    totals.open = Math.max(totals.due - totals.paid, 0);
    return totals;
  }
  private sortHierarchyByName(items: any[] | null | undefined) {
    return [...(items || [])].sort((first, second) =>
      String(first?.name || "").localeCompare(
        String(second?.name || ""),
        "pt-BR",
        { numeric: true, sensitivity: "base" },
      ),
    );
  }
  sortedBuildings(venue: any) {
    return this.sortHierarchyByName(venue?.buildings);
  }
  sortedFloors(building: any) {
    return this.sortHierarchyByName(building?.floors);
  }
  private spaceTypeSortOrder(type: string | null | undefined) {
    if (type === "SALA" || type === "SALA_COORDENACAO") return 0;
    if (type === "CORREDOR") return 1;
    if (type === "BANHEIRO") return 2;
    return 3;
  }
  floorSpaces(floor: any) {
    const spaces: any[] = floor?.spaces?.length
      ? floor.spaces
      : (floor?.sectors || []).flatMap(
          (sector: any) => sector.spaces || [],
        );
    return [...spaces].sort(
      (first, second) =>
        this.spaceTypeSortOrder(first?.type) -
          this.spaceTypeSortOrder(second?.type) ||
        String(first?.name || "").localeCompare(
          String(second?.name || ""),
          "pt-BR",
          { numeric: true, sensitivity: "base" },
        ),
    );
  }
  mapFloorSpaces(floor: any) {
    return this.floorSpaces(floor).filter(
        (space: any) => space.type !== "SALA_COORDENACAO",
    );
  }
  floorRoomSpaces(floor: any) {
    return this.floorSpaces(floor).filter((space: any) => space.type === "SALA");
  }
  get availableSpaces() {
    return (this.selected?.venues || []).flatMap((venue: any) =>
      this.sortedBuildings(venue).flatMap((building: any) =>
        this.sortedFloors(building).flatMap((floor: any) =>
          this.floorSpaces(floor).map((space: any) => ({
            id: space.id,
            name: space.name,
            type: space.type,
            floor: floor.name,
            floorCode: floor.code,
            building: building.name,
            venue: venue.name,
          })),
        ),
      ),
    );
  }
  get assignableSpaces() {
    return this.availableSpaces.filter(
      (space: any) => space.type !== "SALA_COORDENACAO",
    );
  }
  get coordinatorRoomSpaces() {
    return this.availableSpaces.filter(
      (space: any) => space.type === "SALA_COORDENACAO",
    );
  }
  coordinatorRoomLabel() {
    if (!this.selected?.coordinatorSpaceId)
      return "Sala de coordenação não definida";
    const space = this.coordinatorRoomSpaces.find(
      (entry: any) => entry.id === this.selected.coordinatorSpaceId,
    );
    if (!space) return "Sala cadastrada não localizada";
    return `${space.venue} · ${space.building} · ${space.floor} · ${space.name}`;
  }
  get availableFloors(): any[] {
    const floors = (this.selected?.venues || []).flatMap((venue: any) => [
      ...this.sortHierarchyByName(venue.floors).map((floor: any) => ({
        id: floor.id,
        venue: venue.name,
        building: "Sem prédio",
        floor: floor.name,
        name: `${venue.name} · Sem prédio · ${floor.name}`,
      })),
      ...this.sortedBuildings(venue).flatMap((building: any) =>
        this.sortedFloors(building).map((floor: any) => ({
          id: floor.id,
          venue: venue.name,
          building: building.name,
          floor: floor.name,
          name: `${venue.name} · ${building.name} · ${floor.name}`,
        })),
      ),
    ]);
    return [...new Map(floors.map((floor: any) => [floor.id, floor])).values()];
  }
  get scaleVenues() {
    return (this.selected?.venues || []).map((venue: any) => ({
      ...venue,
      buildings: this.sortedBuildings(venue).map((building: any) => ({
        ...building,
        floors: this.sortedFloors(building).map((floor: any) => ({
          ...floor,
          spaces: this.floorSpaces(floor).map((space: any) => ({
            ...space,
            participants: (this.selected?.participations || [])
              .filter((p: any) =>
                (p.assignments || []).some(
                  (a: any) =>
                    a.spaceId === space.id || a.space?.id === space.id,
                ),
              )
              .map((p: any) => p.user?.name || "Membro da equipe"),
          })),
        })),
      })),
    }));
  }
  scaleSpaceLabel(space: any) {
    const name = String(space?.name || "").trim();
    return name ? name.toLocaleUpperCase("pt-BR") : "AMBIENTE";
  }
  get canManageSelectedEvent() {
    return (
      this.user?.role === "COORDENADOR" ||
      (this.selected?.assistants || []).some(
        (a: any) => a.userId === this.user?.id,
      )
    );
  }
  get dashboardSpaces() {
    const reported = this.dashboard?.spaces;
    if (reported?.length) {
      const availableSpaces = this.availableSpaces;
      const coordinatorRoomIds = new Set(
        availableSpaces
          .filter((space: any) => space.type === "SALA_COORDENACAO")
          .map((space: any) => space.id),
      );
      const spacesById = new Map<string, any>(
        availableSpaces.map(
          (space: any): [string, any] => [space.id, space],
        ),
      );
      const locationOrder = new Map<string, number>(
        availableSpaces.map(
          (space: any, index: number): [string, number] => [space.id, index],
        ),
      );
      return reported
        .filter(
          (space: any) =>
            space.type !== "SALA_COORDENACAO" &&
            !coordinatorRoomIds.has(space.id),
        )
        .map((space: any) => {
          const hierarchy = spacesById.get(space.id);
          return {
            ...space,
            building:
              hierarchy?.building ||
              space.building?.name ||
              space.building ||
              "Prédio não informado",
            floor:
              hierarchy?.floor ||
              space.floor?.name ||
              space.floor ||
              "Andar não informado",
          };
        })
        .sort((first: any, second: any) => {
          const firstOrder = locationOrder.get(first.id);
          const secondOrder = locationOrder.get(second.id);
          if (firstOrder !== undefined && secondOrder !== undefined)
            return firstOrder - secondOrder;
          if (firstOrder !== undefined) return -1;
          if (secondOrder !== undefined) return 1;
          const compareName = (firstName: any, secondName: any) =>
            String(firstName || "").localeCompare(
              String(secondName || ""),
              "pt-BR",
              { numeric: true, sensitivity: "base" },
            );
          return (
            compareName(
              first.venue?.name || first.venue,
              second.venue?.name || second.venue,
            ) ||
            compareName(first.building, second.building) ||
            compareName(first.floor, second.floor) ||
            this.spaceTypeSortOrder(first.type) -
              this.spaceTypeSortOrder(second.type) ||
            compareName(first.name, second.name)
          );
        });
    }
    return this.availableSpaces
      .filter((entry: any) => entry.type !== "SALA_COORDENACAO")
      .map((entry: any) => {
        const space = this.selected.venues
          .flatMap((v: any) =>
            v.buildings.flatMap((b: any) =>
              b.floors.flatMap((f: any) => this.floorSpaces(f)),
            ),
          )
          .find((s: any) => s.id === entry.id);
        const assigned = new Set(
          (this.selected.participations || [])
            .filter((p: any) =>
              (p.assignments || []).some(
                (a: any) =>
                  a.spaceId === entry.id || a.space?.id === entry.id,
              ),
            )
            .map((p: any) => p.id),
        ).size;
        const needed = space?.requiredStaff || 0;
        return {
          ...entry,
          type: space?.type || entry.type || "SALA",
          needed,
          assigned,
          status:
            assigned >= needed ? "COMPLETE" : assigned ? "PARTIAL" : "EMPTY",
        };
      });
  }
  headers() {
    return new HttpHeaders({ Authorization: `Bearer ${this.token}` });
  }
  private escapePopupHtml(value: any) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }
  private async formPopup(
    title: string,
    fields: any[],
    save?: (values: Record<string, string>) => Promise<void>,
  ): Promise<Record<string, string> | null> {
    const html = `<div class="swal-form-fields">${fields
      .map((field) => {
        const label = this.escapePopupHtml(field.label);
        const id = `popup-${field.name}`;
        let control: string;
        if (field.type === "select") {
          const placeholder = field.placeholder
            ? `<option value="" ${field.required ? "disabled" : ""} ${field.value ? "" : "selected"}>${this.escapePopupHtml(field.placeholder)}</option>`
            : "";
          const options = (field.options || [])
            .map(
              (option: any) =>
                `<option value="${this.escapePopupHtml(option.value)}" ${String(field.value || "") === String(option.value) ? "selected" : ""}>${this.escapePopupHtml(option.label)}</option>`,
            )
            .join("");
          control = `<label class="swal-form-label" for="${id}">${label}</label><select id="${id}" class="swal2-select" ${field.required ? "required" : ""}>${placeholder}${options}</select>`;
        } else {
          control = `<label class="swal-form-label" for="${id}">${label}</label><input id="${id}" class="swal2-input${field.uppercase ? " hierarchy-name" : ""}" type="${field.type || "text"}" ${field.inputmode ? `inputmode="${this.escapePopupHtml(field.inputmode)}"` : ""} ${Number.isInteger(field.maxlength) ? `maxlength="${field.maxlength}"` : ""} placeholder="${this.escapePopupHtml(field.placeholder || "")}" value="${this.escapePopupHtml(field.value ?? "")}" ${field.required ? "required" : ""} ${field.type === "number" ? `min="${field.min ?? 0}" step="${field.step || "any"}"` : ""}>`;
        }
        return `<div id="popup-field-${field.name}">${control}</div>`;
      })
      .join("")}</div>`;
    const result = await Swal.fire<Record<string, string>>({
      title,
      html,
      customClass: {
        popup: "swal-form-popup",
        confirmButton: "save-action",
        cancelButton: "cancel-action",
      },
      focusConfirm: false,
      showCancelButton: true,
      showLoaderOnConfirm: !!save,
      allowOutsideClick: () => !Swal.isLoading(),
      allowEscapeKey: () => !Swal.isLoading(),
      confirmButtonText: "Salvar",
      cancelButtonText: "Cancelar",
      didOpen: () => {
        document
          .querySelector<HTMLInputElement>(
            ".swal2-popup .swal2-input, .swal2-popup .swal2-select",
          )
          ?.focus();
        for (const field of fields) {
          const rule = field.visibleWhen || field.hiddenWhen;
          if (!rule) continue;
          const source = document.getElementById(
            `popup-${rule.field}`,
          ) as HTMLInputElement | HTMLSelectElement | null;
          const container = document.getElementById(`popup-field-${field.name}`);
          const updateVisibility = () => {
            if (container)
              container.hidden =
                field.hiddenWhen
                  ? source?.value === rule.value
                  : source?.value !== rule.value;
          };
          source?.addEventListener("change", updateVisibility);
          updateVisibility();
        }
      },
      preConfirm: async () => {
        const values: Record<string, string> = {};
        for (const field of fields) {
          const element = document.getElementById(`popup-${field.name}`) as
            | HTMLInputElement
            | HTMLSelectElement
            | null;
          const value = String(element?.value || "").trim();
          const isHidden =
            document.getElementById(`popup-field-${field.name}`)?.hidden ||
            false;
          if (field.required && !value && !isHidden) {
            Swal.showValidationMessage(
              `Preencha o campo ${field.label.toLowerCase()}.`,
            );
            return false;
          }
          if (
            !isHidden &&
            field.type === "number" &&
            value !== "" &&
            (!Number.isFinite(Number(value)) ||
              Number(value) < Number(field.min ?? 0))
          ) {
            Swal.showValidationMessage(
              `${field.label} deve ser no mínimo ${field.min ?? 0}.`,
            );
            return false;
          }
          values[field.name] = value;
        }
        if (save) {
          try {
            await save(values);
          } catch (error: any) {
            const message = error?.error?.message;
            Swal.showValidationMessage(
              Array.isArray(message) ? message.join(", ")
                : typeof message === "string" ? message : "Não foi possível salvar o cadastro.",
            );
            return false;
          }
        }
        return values;
      },
    });
    return result.isConfirmed ? result.value || null : null;
  }
  private async multiFormPopup(
    title: string,
    fields: any[],
  ): Promise<Record<string, string>[] | null> {
    const renderField = (field: any, rowIndex: number) => {
      const label = this.escapePopupHtml(field.label);
      const id = `multi-popup-${rowIndex}-${field.name}`;
      let control: string;
      if (field.type === "toggle") {
        const value = String(field.value ?? "false");
        control = `<span class="swal-form-label">${label}</span><input id="${id}" type="hidden" data-field-name="${field.name}" value="${this.escapePopupHtml(value)}"><div class="multi-form-toggle" role="group" aria-label="${label}"><button type="button" data-toggle-value="false" aria-pressed="${value === "false"}" class="${value === "false" ? "selected" : ""}">Não</button><button type="button" data-toggle-value="true" aria-pressed="${value === "true"}" class="${value === "true" ? "selected" : ""}">Sim</button></div>`;
      } else if (field.type === "select") {
        const placeholder = field.placeholder
          ? `<option value="" ${field.required ? "disabled" : ""} selected>${this.escapePopupHtml(field.placeholder)}</option>`
          : "";
        const options = (field.options || [])
          .map(
            (option: any) =>
              `<option value="${this.escapePopupHtml(option.value)}">${this.escapePopupHtml(option.label)}</option>`,
          )
          .join("");
        control = `<label class="swal-form-label" for="${id}">${label}</label><select id="${id}" class="swal2-select" data-field-name="${field.name}" ${field.required ? "required" : ""}>${placeholder}${options}</select>`;
      } else {
        control = `<label class="swal-form-label" for="${id}">${label}</label><input id="${id}" class="swal2-input${field.uppercase ? " hierarchy-name" : ""}" type="${field.type || "text"}" data-field-name="${field.name}" ${field.inputmode ? `inputmode="${this.escapePopupHtml(field.inputmode)}"` : ""} ${Number.isInteger(field.maxlength) ? `maxlength="${field.maxlength}"` : ""} placeholder="${this.escapePopupHtml(field.placeholder || "")}" value="${this.escapePopupHtml(field.value ?? "")}" ${field.required ? "required" : ""} ${field.type === "number" ? `min="${field.min ?? 0}" step="${field.step || "any"}"` : ""}>`;
      }
      return `<div class="multi-form-field" data-field-wrapper="${field.name}">${control}</div>`;
    };
    const renderRow = (rowIndex: number) =>
      `<section class="multi-form-row"><div class="multi-form-row-heading"><strong>Cadastro ${rowIndex + 1}</strong><button type="button" class="multi-form-remove-row" aria-label="Remover cadastro">Remover</button></div><div class="multi-form-fields">${fields.map((field) => renderField(field, rowIndex)).join("")}</div></section>`;
    let nextRowIndex = 1;
    const result = await Swal.fire<Record<string, string>[]>({
      title,
      html: `<div class="multi-form-popup"><div class="multi-form-rows">${renderRow(0)}</div><button type="button" class="multi-form-add-row">+ Adicionar outra linha</button></div>`,
      customClass: {
        popup: "swal-form-popup multi-form-popup-modal",
        confirmButton: "save-action",
        cancelButton: "cancel-action",
      },
      focusConfirm: false,
      showCancelButton: true,
      confirmButtonText: "Salvar tudo",
      cancelButtonText: "Cancelar",
      didOpen: () => {
        const rowsContainer = document.querySelector<HTMLElement>(
          ".swal2-popup .multi-form-rows",
        );
        const attachVisibilityHandlers = (row: HTMLElement) => {
          row.querySelectorAll<HTMLElement>(".multi-form-toggle").forEach(
            (toggle) => {
              toggle.addEventListener("click", (event) => {
                const target = event.target;
                if (!(target instanceof HTMLElement)) return;
                const button = target.closest<HTMLButtonElement>(
                  "[data-toggle-value]",
                );
                const fieldName = toggle
                  .closest<HTMLElement>(".multi-form-field")
                  ?.dataset.fieldWrapper;
                const input = fieldName
                  ? row.querySelector<HTMLInputElement>(
                      `[data-field-name="${fieldName}"]`,
                    )
                  : null;
                if (!button || !input) return;
                input.value = button.dataset.toggleValue || "false";
                toggle
                  .querySelectorAll<HTMLButtonElement>("[data-toggle-value]")
                  .forEach((option) => {
                    const selected =
                      option.dataset.toggleValue === input.value;
                    option.classList.toggle("selected", selected);
                    option.setAttribute("aria-pressed", String(selected));
                  });
                input.dispatchEvent(new Event("change", { bubbles: true }));
              });
            },
          );
          for (const field of fields) {
            const rule = field.visibleWhen || field.hiddenWhen;
            if (!rule) continue;
            const source = row.querySelector<HTMLSelectElement | HTMLInputElement>(
              `[data-field-name="${rule.field}"]`,
            );
            const wrapper = row.querySelector<HTMLElement>(
              `[data-field-wrapper="${field.name}"]`,
            );
            const updateVisibility = () => {
              if (wrapper)
                wrapper.hidden =
                  field.hiddenWhen
                    ? source?.value === rule.value
                    : source?.value !== rule.value;
            };
            source?.addEventListener("change", updateVisibility);
            updateVisibility();
          }
        };
        rowsContainer
          ?.querySelectorAll<HTMLElement>(".multi-form-row")
          .forEach(attachVisibilityHandlers);
        document
          .querySelector<HTMLButtonElement>(".multi-form-add-row")
          ?.addEventListener("click", () => {
            rowsContainer?.insertAdjacentHTML(
              "beforeend",
              renderRow(nextRowIndex++),
            );
            const newRow = rowsContainer?.lastElementChild;
            if (newRow instanceof HTMLElement)
              attachVisibilityHandlers(newRow);
          });
        rowsContainer?.addEventListener("click", (event) => {
          const target = event.target;
          if (!(target instanceof HTMLElement)) return;
          const removeButton = target.closest(".multi-form-remove-row");
          if (!removeButton || rowsContainer.childElementCount <= 1) return;
          removeButton.closest(".multi-form-row")?.remove();
        });
        document
          .querySelector<HTMLInputElement>(
            ".swal2-popup .multi-form-row .swal2-input, .swal2-popup .multi-form-row .swal2-select",
          )
          ?.focus();
      },
      preConfirm: () => {
        const rowsContainer = document.querySelector<HTMLElement>(
          ".swal2-popup .multi-form-rows",
        );
        const rowElements = Array.from(
          rowsContainer?.querySelectorAll<HTMLElement>(".multi-form-row") || [],
        );
        if (!rowElements.length) {
          Swal.showValidationMessage("Adicione ao menos uma linha.");
          return false;
        }
        const validValues: Record<string, string>[] = [];
        for (const [rowIndex, row] of rowElements.entries()) {
          const rowValues: Record<string, string> = {};
          let validRow = true;
          for (const field of fields) {
            const element = row.querySelector<
              HTMLInputElement | HTMLSelectElement
            >(`[data-field-name="${field.name}"]`);
            const value = String(element?.value || "").trim();
            const isHidden =
              row.querySelector<HTMLElement>(
                `[data-field-wrapper="${field.name}"]`,
              )?.hidden || false;
            if (field.required && !value && !isHidden) {
              Swal.showValidationMessage(
                `Preencha o campo ${field.label.toLowerCase()} na linha ${rowIndex + 1}.`,
              );
              validRow = false;
              break;
            }
            if (!isHidden && field.type === "number" && value !== "") {
              const numberValue = Number(value);
              if (
                !Number.isFinite(numberValue) ||
                numberValue < Number(field.min ?? 0) ||
                (field.integer && !Number.isInteger(numberValue))
              ) {
                Swal.showValidationMessage(
                  `${field.label} deve ser um número válido${field.integer ? " inteiro" : ""} e no mínimo ${field.min ?? 0}.`,
                );
                validRow = false;
                break;
              }
            }
            rowValues[field.name] = value;
          }
          if (!validRow) return false;
          validValues.push(rowValues);
        }
        for (const field of fields.filter((item) => item.unique)) {
          const existing = new Set(
            (field.existingValues || []).map((value: any) =>
              String(value ?? "")
                .trim()
                .toLocaleLowerCase(),
            ),
          );
          const seen = new Set<string>();
          for (let index = 0; index < validValues.length; index++) {
            const value = String(validValues[index][field.name] || "")
              .trim()
              .toLocaleLowerCase();
            if (!value) continue;
            if (existing.has(value) || seen.has(value)) {
              Swal.showValidationMessage(
                `${field.label} não pode se repetir nem já estar cadastrado (linha ${index + 1}).`,
              );
              return false;
            }
            seen.add(value);
          }
        }
        return validValues;
      },
    });
    return result.isConfirmed ? result.value || null : null;
  }
  private async createRowsSequentially<T>(
    rows: Record<string, string>[],
    entityName: string,
    request: (values: Record<string, string>) => Observable<T>,
    onCreated: (created: T, values: Record<string, string>) => void,
  ): Promise<T[] | null> {
    const created: T[] = [];
    for (const values of rows) {
      let result: T;
      try {
        result = await firstValueFrom(request(values));
      } catch (error) {
        const progress =
          created.length === 0
            ? "Nenhum item foi criado."
            : `${created.length} ${created.length === 1 ? "item foi criado" : "itens foram criados"} antes da falha.`;
        this.showError(
          error,
          `Não foi possível concluir o cadastro de ${entityName}. ${progress}`,
        );
        return null;
      }
      created.push(result);
      onCreated(result, values);
    }
    return created;
  }
  navigate(section: AppComponent["activeSection"]) {
    this.mobileMenuOpen = false;
    if (this.user?.role === "RESPONSAVEL_BANCA") {
      this.activeSection = "board-report";
      this.loadBoardReports();
      return;
    }
    if (section === "board-report") section = "dashboard";
    if (this.user?.role === "MASTER" && ["events", "operations", "participants", "functions", "payments"].includes(section)) section = "admin";
    if (this.coordinatorAccessRestricted && section !== "profile") section = "profile";
    if (section === "operations" && !this.canOpenOperations)
      section = "dashboard";
    if (section === "participants" && this.user?.role !== "COORDENADOR")
      section = "dashboard";
    if (section === "functions" && this.user?.role !== "COORDENADOR")
      section = "dashboard";
    if (section === "payments" && this.user?.role !== "COORDENADOR")
      section = "dashboard";
    if (this.user?.role !== "MASTER" && (section === "admin" || section === "master-coordinators" || section === "master-board-members" || section === "master-logs")) section = "dashboard";
    this.activeSection = section;
    this.error = "";
    if (section === "profile") {
      this.loadOwnProfile();
      if (this.user?.role === "COORDENADOR") this.loadCoordinatorSubscription();
    }
    if (section === "participants") {
      this.loadParticipantRoster();
      this.loadParticipantDirectory();
    }
    if (section === "functions") this.loadCoordinatorFunctions();
    if (section === "payments") {
      this.loadRpaTemplate();
      for (const event of this.paymentEvents) this.loadNotifications(event);
    }
    if (section !== "operations") {
      this.pendingCrudSection = null;
      localStorage.removeItem("selectedEventId");
      this.selected = null;
      this.dashboard = null;
      this.loadingDashboard = false;
    }
    if (section === "master-coordinators") this.loadMasterCoordinators();
    if (section === "master-logs") this.loadMasterLogs();
    if (section === "master-board-members") this.loadMasterBoardAccounts();
  }
  navigateToCrud(
    section: "structure" | "participants" | "mailbags" | "checklist" | "notices",
  ) {
    this.mobileMenuOpen = false;
    this.activeSection = "operations";
    this.error = "";
    this.pendingCrudSection = section;
    this.expandedPanels[section] = true;
    if (this.selected) this.scrollToCrud(section);
  }
  crudLabel(section: string | null) {
    return (
      (
        {
          structure: "a estrutura de locais e espaços",
          participants: "o cadastro da equipe",
          mailbags: "os malotes",
          checklist: "o checklist",
          notices: "os avisos",
        } as Record<string, string>
      )[section || ""] || "o cadastro"
    );
  }
  scrollToCrud(section: string) {
    setTimeout(() => {
      document
        .getElementById(`crud-${section}`)
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
      this.pendingCrudSection = null;
    }, 120);
  }
  private normalizeEventScheduleDetails(details: any = null) {
    const legacyTime = (shift: "morning" | "afternoon", activityName: string) =>
      details?.activities?.find(
        (activity: any) =>
          String(activity?.activity || "").toLocaleLowerCase("pt-BR") ===
          activityName.toLocaleLowerCase("pt-BR"),
      )?.[shift] || "";
    const normalizeShift = (shift: "morning" | "afternoon") => {
      const previous = details?.[shift] || {};
      return {
        examType: previous.examType || "",
        coordinatorArrival:
          previous.coordinatorArrival ||
          legacyTime(shift, "Chegada dos Coordenadores"),
        teamArrival:
          previous.teamArrival ||
          legacyTime(shift, "Chegada da Equipe de Aplicação"),
        venueCheck:
          previous.venueCheck ||
          legacyTime(shift, "Conferência e Organização Final do Local"),
        gatesOpen:
          previous.gatesOpen || legacyTime(shift, "Abertura dos Portões"),
        gatesClose:
          previous.gatesClose || legacyTime(shift, "Fechamento dos Portões"),
        examStart:
          previous.examStart ||
          previous.startTime ||
          legacyTime(shift, "Início da Prova"),
        exitWithoutQuestionBooklet:
          previous.exitWithoutQuestionBooklet ||
          legacyTime(shift, "Saída SEM o Caderno de Questões"),
        exitWithQuestionBooklet:
          previous.exitWithQuestionBooklet ||
          legacyTime(shift, "Saída COM o Caderno de Questões"),
        examEndWithoutExtraTime:
          previous.examEndWithoutExtraTime ||
          previous.endTime ||
          legacyTime(shift, "Término da Prova SEM Tempo Adicional"),
        examEndWithExtraTime:
          previous.examEndWithExtraTime ||
          legacyTime(shift, "Término da Prova COM Tempo Adicional"),
      };
    };
    return {
      description: details?.description || "",
      morning: normalizeShift("morning"),
      afternoon: normalizeShift("afternoon"),
    };
  }
  beginCreateEvent() {
    this.cancelEventEdit();
    this.activeSection = "events";
    this.showCreate = true;
  }
  async forgotPassword(): Promise<void> {
    const result = await Swal.fire<{ message: string }>({
      title: "Recuperar acesso",
      text: "Informe o e-mail de login. A senha provisória será enviada ao WhatsApp cadastrado.",
      input: "email",
      inputLabel: "E-mail de acesso",
      inputValue: this.email,
      inputAttributes: { autocomplete: "email", maxlength: "254", required: "true" },
      showCancelButton: true,
      confirmButtonText: "Solicitar senha",
      cancelButtonText: "Cancelar",
      showLoaderOnConfirm: true,
      allowOutsideClick: () => !Swal.isLoading(),
      preConfirm: async (email: string) => {
        if (!email.trim()) {
          Swal.showValidationMessage("Informe o e-mail de acesso.");
          return false;
        }
        try {
          return await firstValueFrom(this.http.post<{ message: string }>(
            `${this.api}/auth/forgot-password`, { email: email.trim() },
          ));
        } catch {
          Swal.showValidationMessage("Não foi possível registrar a solicitação. Confira o e-mail e tente novamente.");
          return false;
        }
      },
    });
    if (!result.isConfirmed || !result.value) return;
    await Swal.fire({
      icon: "info",
      title: "Solicitação registrada",
      text: result.value.message,
      confirmButtonText: "Entendi",
    });
  }

  login() {
    this.error = "";
    this.http
      .post<any>(`${this.api}/auth/login`, {
        email: this.email,
        password: this.password,
      })
      .subscribe({
        next: (r) => {
          this.token = r.accessToken;
          this.user = r.user;
          this.masterLoginEmail = r.user.role === "MASTER" ? r.user.email : "";
          this.forcePasswordChange = !!r.user.mustChangePassword;
          localStorage.setItem("token", this.token);
          localStorage.setItem("user", JSON.stringify(this.user));
          this.activeSection = r.user.role === "MASTER" ? "admin"
            : r.user.role === "RESPONSAVEL_BANCA" ? "board-report" : "dashboard";
          if (!this.forcePasswordChange) this.load();
        },
        error: () => (this.error = "E-mail ou senha inválidos."),
      });
  }
  changeTemporaryPassword() {
    if (this.newPassword.length < 8) {
      this.error = "A senha deve ter ao menos 8 caracteres.";
      return;
    }
    if (this.newPassword !== this.confirmPassword) {
      this.error = "As senhas não conferem.";
      return;
    }
    this.http
      .post<any>(
        `${this.api}/auth/change-password`,
        { password: this.newPassword },
        { headers: this.headers() },
      )
      .subscribe({
        next: (r) => {
          this.token = r.accessToken;
          this.user = r.user;
          localStorage.setItem("token", this.token);
          localStorage.setItem("user", JSON.stringify(this.user));
          this.forcePasswordChange = false;
          this.error = "";
          this.newPassword = "";
          this.confirmPassword = "";
          this.load();
        },
        error: (e) =>
          (this.error =
            e.error?.message || "Não foi possível salvar a nova senha."),
      });
  }
  completeMasterSetup() {
    const email = this.masterLoginEmail.trim().toLowerCase();
    if (!email || email === String(this.user?.email || "").toLowerCase()) {
      this.error = "Informe um e-mail de acesso diferente do e-mail inicial.";
      return;
    }
    if (this.newPassword.length < 12) {
      this.error = "A senha master deve ter ao menos 12 caracteres.";
      return;
    }
    if (this.newPassword !== this.confirmPassword) {
      this.error = "As senhas não conferem.";
      return;
    }
    this.http.post<any>(`${this.api}/auth/master-setup`, { email, password: this.newPassword }, { headers: this.headers() }).subscribe({
      next: (r) => {
        this.token = r.accessToken;
        this.user = r.user;
        localStorage.setItem("token", this.token);
        localStorage.setItem("user", JSON.stringify(this.user));
        this.forcePasswordChange = false;
        this.error = "";
        this.email = r.user.email;
        this.masterLoginEmail = r.user.email;
        this.password = "";
        this.newPassword = "";
        this.confirmPassword = "";
        this.activeSection = "admin";
        this.load();
      },
      error: (e) => (this.error = e.error?.message || "Não foi possível atualizar as credenciais master."),
    });
  }
  toggleMobileMenu() {
    this.mobileMenuOpen = !this.mobileMenuOpen;
  }
  logout() {
    this.mobileMenuOpen = false;
    this.forcePasswordChange = false;
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    localStorage.removeItem("selectedEventId");
    this.token = "";
    this.user = null;
    this.events = [];
    this.boardReports = [];
    this.boardAccounts = [];
    this.participantRoster = [];
    this.participantDirectory = [];
    this.selected = null;
    this.dashboard = null;
    this.loadingDashboard = false;
  }
  load() {
    if (!this.token || !this.user) return;
    if (this.user.role === "RESPONSAVEL_BANCA") {
      this.loadBoardReports();
      return;
    }
    if (this.user.role === "MASTER") {
      this.loadOwnProfile();
      return;
    }
    if (this.user.role === "COORDENADOR") {
      this.subscriptionBlocked = null;
      this.loadCoordinatorFunctions();
    }
    this.loadingEvents = true;
    this.eventLoadError = false;
    this.http
      .get<any[]>(`${this.api}/events`, { headers: this.headers() })
      .subscribe({
        next: (r) => {
          const selectedEventId = this.selected?.id;
          this.reconcileEvents(r);
          if (this.user?.role === "COORDENADOR")
            this.loadParticipantRoster();
          if (selectedEventId) {
            if (!this.events.some((event) => event.id === selectedEventId)) {
              this.selected = null;
              this.dashboard = null;
              localStorage.removeItem("selectedEventId");
            }
          } else {
            const savedEventId = localStorage.getItem("selectedEventId");
            if (savedEventId) {
              const event = this.events.find((e) => e.id === savedEventId);
              if (event) this.openEvent(event);
              else localStorage.removeItem("selectedEventId");
            }
          }
          this.loadingEvents = false;
          if (
            this.activeSection === "operations" &&
            this.selected &&
            this.user?.role === "COORDENADOR"
          )
            this.loadNotifications();
        },
        error: (e) => {
          this.loadingEvents = false;
          if (e.status === 401) {
            this.logout();
            this.error = "Sua sessão expirou. Entre novamente.";
          } else if (e.status === 403 && String(e.error?.message || "").includes("Defina o e-mail de acesso")) {
            this.logout();
            this.error = "Entre novamente para concluir a troca obrigatória das credenciais.";
          } else if (e.status === 403 && String(e.error?.message || "").includes("Mensalidade pendente")) {
            this.subscriptionBlocked = true;
            this.activeSection = "profile";
            this.selected = null;
            localStorage.removeItem("selectedEventId");
            this.error = "A mensalidade está pendente. Consulte o valor e o status em Meu perfil.";
          } else {
            this.eventLoadError = true;
          }
        },
      });
    if (this.user?.role === "COORDENADOR")
      this.http
        .get<
          any[]
        >(`${this.api}/dashboard/absences`, { headers: this.headers() })
        .subscribe({
          next: (r) =>
            (this.coordinatorAbsences = [...r].sort((first, second) => {
              const firstDate = first?.date ? String(first.date).slice(0, 10) : "9999-12-31";
              const secondDate = second?.date ? String(second.date).slice(0, 10) : "9999-12-31";
              return firstDate.localeCompare(secondDate) || String(first?.event || "").localeCompare(String(second?.event || ""), "pt-BR", { sensitivity: "base" });
            })),
          error: () => (this.coordinatorAbsences = []),
        });
    if (this.user?.role === "PARTICIPANTE")
      this.http
        .get<any>(`${this.api}/dashboard/me`, { headers: this.headers() })
        .subscribe({
          next: (r) => (this.personal = r),
          error: () => (this.personal = null),
        });
    this.loadOwnProfile();
    if (this.user?.role === "COORDENADOR") this.loadCoordinatorSubscription();
  }

  loadCoordinatorSubscription() {
    this.http.get<any>(`${this.api}/privacy/subscription`, { headers: this.headers() }).subscribe({
      next: (value) => {
        this.coordinatorSubscription = value;
        const paidUntil = value.paidUntil ? new Date(value.paidUntil).getTime() : 0;
        this.subscriptionBlocked = !value.vipAccess && (Number(value.monthlyFee || 0) <= 0 || paidUntil <= Date.now());
        if (this.subscriptionBlocked) {
          this.activeSection = "profile";
          this.selected = null;
          localStorage.removeItem("selectedEventId");
        }
      },
      error: () => (this.coordinatorSubscription = null),
    });
  }
  loadOwnProfile() {
    this.http.get<any>(`${this.api}/users/me`, { headers: this.headers() }).subscribe({
      next: (r) => {
        this.profile = r;
        this.profileDraft = { name: r.name, phone: this.phoneDigits(r.phone), pixKey: r.pixKey || "", pixKeyType: r.pixKeyType || "", participantRegistrationFormUrl: r.participantRegistrationFormUrl || "", participantRegistrationSheetUrl: r.participantRegistrationSheetUrl || "", participantRegistrationFormEditUrl: r.participantRegistrationFormEditUrl || "" };
        if (this.user?.role === "MASTER") {
          this.masterCredentialEmail = r.email;
          this.masterCredentialName = r.name;
        }
        this.showPixOnboarding = this.user?.role === "PARTICIPANTE" && !r.pixKey;
      },
      error: () => (this.profile = null),
    });
  }
  private loadBoardReports() {
    const token = this.token;
    this.loadingBoardReports = true;
    this.boardReportsLoadError = false;
    this.boardReports = [];
    this.http.get<BoardEventReport[]>(`${this.api}/banca/events`, { headers: this.headers() }).subscribe({
      next: (rows) => {
        if (this.token !== token) return;
        this.boardReports = rows;
        this.loadingBoardReports = false;
      },
      error: () => {
        if (this.token !== token) return;
        this.loadingBoardReports = false;
        this.boardReportsLoadError = true;
      },
    });
  }

  async addBoardMember(event: any) {
    const values = await this.formPopup("Vincular responsável da banca", [
      { name: "email", label: "E-mail de acesso", type: "email", maxlength: 254, required: true },
      { name: "name", label: "Nome completo (nova conta)", maxlength: 120 },
      { name: "phone", label: "WhatsApp com DDD (nova conta)", type: "tel", maxlength: 30 },
    ], async (data) => {
      const user = await firstValueFrom(this.http.post<BoardMember>(
        `${this.api}/banca/events/${event.id}/responsaveis`, data, { headers: this.headers() },
      ));
      const members: { user: BoardMember }[] = event.boardMembers ?? [];
      event.boardMembers = [...members.filter((member) => member.user.id !== user.id), { user }].sort(
        (first, second) => first.user.name.localeCompare(second.user.name, "pt-BR", { sensitivity: "base" }),
      );
    });
    if (values) this.successAlert("Responsável vinculado", "No primeiro acesso, use “Esqueci minha senha” para receber a senha provisória no WhatsApp cadastrado.");
  }

  async removeBoardMember(event: any, user: BoardMember) {
    const result = await Swal.fire({
      icon: "warning",
      title: "Remover vínculo?",
      text: `${user.name} perderá acesso ao relatório de ${event.name}.`,
      showCancelButton: true,
      confirmButtonText: "Remover",
      cancelButtonText: "Cancelar",
      customClass: { confirmButton: "confirm-danger" },
    });
    if (!result.isConfirmed) return;
    this.http.delete(`${this.api}/banca/events/${event.id}/responsaveis/${user.id}`, { headers: this.headers() }).subscribe({
      next: () => {
        event.boardMembers = event.boardMembers.filter((member: { user: BoardMember }) => member.user.id !== user.id);
        this.successAlert("Vínculo removido", "O acesso ao relatório deste evento foi revogado.");
      },
      error: (error) => this.showError(error, "Não foi possível remover o vínculo."),
    });
  }

  get sortedBoardAccounts() {
    return [...this.boardAccounts].sort((first, second) =>
      first.name.localeCompare(second.name, "pt-BR", { sensitivity: "base" }),
    );
  }

  private loadMasterBoardAccounts() {
    const token = this.token;
    this.loadingBoardAccounts = true;
    this.boardAccountsLoadError = false;
    this.http.get<BoardAccount[]>(`${this.api}/master/board-members`, { headers: this.headers() }).subscribe({
      next: (rows) => {
        if (this.token !== token) return;
        this.boardAccounts = rows;
        this.loadingBoardAccounts = false;
      },
      error: () => {
        if (this.token !== token) return;
        this.loadingBoardAccounts = false;
        this.boardAccountsLoadError = true;
      },
    });
  }

  async createMasterBoardMember() {
    const values = await this.formPopup("Cadastrar responsável da banca", [
      { name: "name", label: "Nome completo", maxlength: 120, required: true },
      { name: "email", label: "E-mail de acesso", type: "email", maxlength: 254, required: true },
      { name: "phone", label: "WhatsApp com DDD", type: "tel", maxlength: 30, required: true },
    ], async (data) => {
      await firstValueFrom(this.http.post<BoardAccount>(
        `${this.api}/master/board-members`, data, { headers: this.headers() },
      ));
      this.loadMasterBoardAccounts();
    });
    if (values) this.successAlert("Responsável cadastrado", "Oriente a pessoa a usar “Esqueci minha senha” para receber a senha provisória no WhatsApp cadastrado.");
  }

  private loadMasterCoordinators() {
    this.loadingMasterCoordinators = true;
    this.masterCoordinatorsLoadError = false;
    this.http.get<any[]>(`${this.api}/master/coordinators`, { headers: this.headers() }).subscribe({
      next: (rows) => {
        this.loadingMasterCoordinators = false;
        this.masterCoordinators = rows || [];
        this.masterFees = Object.fromEntries(this.masterCoordinators.map((row) => [row.id, row.monthlyFee == null ? 0 : Number(row.monthlyFee)]));
      },
      error: () => {
        this.loadingMasterCoordinators = false;
        this.masterCoordinatorsLoadError = true;
      },
    });
  }
  private loadMasterLogs() {
    this.loadingMasterLogs = true;
    this.masterLogsLoadError = false;
    this.http.get<any[]>(`${this.api}/master/logs`, { headers: this.headers() }).subscribe({
      next: (rows) => {
        this.masterLogs = rows || [];
        this.loadingMasterLogs = false;
      },
      error: () => {
        this.masterLogs = [];
        this.loadingMasterLogs = false;
        this.masterLogsLoadError = true;
      },
    });
  }
  async createCoordinator() {
    const values = await this.formPopup("Cadastrar coordenador", [
      { name: "name", label: "Nome completo", required: true },
      { name: "email", label: "E-mail de acesso", type: "email", required: true },
      { name: "phone", label: "WhatsApp", type: "tel", maxlength: 30, placeholder: "(21) 99999-9999", required: true },
      { name: "monthlyFee", label: "Mensalidade (R$; informe 0 para plano VIP)", type: "number", min: 0, step: 0.01, required: true },
    ]);
    if (!values) return;
    this.http.post<any>(`${this.api}/master/coordinators`, { ...values, monthlyFee: Number(values.monthlyFee) }, { headers: this.headers() }).subscribe({
      next: (result) => {
        this.loadMasterCoordinators();
        this.successAlert("Coordenador cadastrado", `Oriente ${result.coordinator.name} a usar “Esqueci minha senha” na tela de login para receber a senha provisória pelo WhatsApp.`);
      },
      error: (e) => this.showError(e, "Não foi possível cadastrar o coordenador."),
    });
  }
  async editCoordinator(coordinator: any) {
    const values = await this.formPopup("Editar coordenador", [
      { name: "name", label: "Nome completo", required: true, value: coordinator.name },
      { name: "email", label: "E-mail de acesso", type: "email", required: true, value: coordinator.email },
      { name: "phone", label: "WhatsApp", type: "tel", maxlength: 30, placeholder: "(21) 99999-9999", value: coordinator.phone ?? "" },
    ], async ({ name, email, phone }) => {
      const updated = await firstValueFrom(this.http.patch<any>(
        `${this.api}/master/coordinators/${coordinator.id}`,
        { name, email, ...(phone ? { phone } : {}) },
        { headers: this.headers() },
      ));
      this.masterCoordinators = this.masterCoordinators.map((entry) =>
        entry.id === updated.id ? { ...entry, ...updated } : entry,
      );
    });
    if (values) this.successAlert("Coordenador atualizado", "Os dados do coordenador foram salvos.");
  }
  saveCoordinatorFee(coordinator: any) {
    this.http.patch<any>(`${this.api}/master/coordinators/${coordinator.id}`, { monthlyFee: this.masterFees[coordinator.id] }, { headers: this.headers() }).subscribe({ next: () => this.loadMasterCoordinators(), error: (e) => this.showError(e, "Não foi possível salvar a mensalidade.") });
  }
  toggleCoordinator(coordinator: any) {
    this.http.patch<any>(`${this.api}/master/coordinators/${coordinator.id}`, { active: !coordinator.active }, { headers: this.headers() }).subscribe({ next: () => this.loadMasterCoordinators(), error: (e) => this.showError(e, "Não foi possível alterar o acesso.") });
  }
  toggleCoordinatorVip(coordinator: any) {
    const vipAccess = !coordinator.vipAccess;
    this.http.patch<any>(`${this.api}/master/coordinators/${coordinator.id}`, { vipAccess }, { headers: this.headers() }).subscribe({
      next: () => this.loadMasterCoordinators(),
      error: (e) => this.showError(e, "Não foi possível alterar o plano VIP."),
    });
  }
  createCoordinatorInvoice(coordinator: any) {
    const now = new Date();
    const periodStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
    this.http.post<any>(`${this.api}/master/coordinators/${coordinator.id}/invoices`, { periodStart, amount: this.masterFees[coordinator.id] ?? coordinator.monthlyFee }, { headers: this.headers() }).subscribe({ next: () => this.loadMasterCoordinators(), error: (e) => this.showError(e, "Não foi possível gerar a cobrança.") });
  }
  setInvoicePaid(coordinator: any, invoice: any, paid: boolean) {
    this.http.post<any>(`${this.api}/master/coordinators/${coordinator.id}/invoices/${invoice.id}/paid`, { paid }, { headers: this.headers() }).subscribe({ next: () => this.loadMasterCoordinators(), error: (e) => this.showError(e, "Não foi possível atualizar o pagamento.") });
  }
  async deleteCoordinator(coordinator: any) {
    const result = await Swal.fire({ icon: "warning", title: "Excluir coordenador?", text: `A conta de ${coordinator.name}, seus eventos e registros serão apagados permanentemente.`, input: "text", inputLabel: `Digite ${coordinator.email} para confirmar`, showCancelButton: true, confirmButtonText: "Excluir coordenador", cancelButtonText: "Cancelar", customClass: { confirmButton: "confirm-danger" }, preConfirm: (value) => value === coordinator.email ? value : (Swal.showValidationMessage("O e-mail informado não confere."), false) });
    if (!result.isConfirmed) return;
    this.http.delete<any>(`${this.api}/master/coordinators/${coordinator.id}`, { headers: this.headers() }).subscribe({ next: () => { this.successAlert("Dados excluídos", "A conta e os dados vinculados foram removidos."); this.loadMasterCoordinators(); }, error: (e) => this.showError(e, "Não foi possível excluir os dados.") });
  }
  async requestCoordinatorDeletion() {
    const isCoordinator = this.user?.role === "COORDENADOR";
    const result = await Swal.fire({ icon: "warning", title: isCoordinator ? "Solicitar exclusão da conta?" : "Solicitar exclusão dos seus dados?", text: isCoordinator ? "A solicitação será enviada ao administrador master para análise e processamento." : "A solicitação ficará visível ao coordenador dos seus eventos para processamento.", showCancelButton: true, confirmButtonText: "Enviar solicitação", cancelButtonText: "Cancelar" });
    if (!result.isConfirmed) return;
    this.http.post<any>(`${this.api}/privacy/deletion-request`, {}, { headers: this.headers() }).subscribe({ next: (response) => { if (this.profile) this.profile.deletionRequestedAt = response.requestedAt; this.successAlert("Solicitação enviada", isCoordinator ? "O administrador master recebeu o pedido de exclusão dos dados." : "O pedido está visível ao coordenador dos seus eventos."); }, error: (e) => this.showError(e, "Não foi possível enviar a solicitação.") });
  }
  phoneDigits(value: string | null | undefined): string {
    return String(value || "").replace(/\D/g, "");
  }
  cpfDigits(value: string | null | undefined): string {
    return String(value || "").replace(/\D/g, "").slice(0, 11);
  }
  formatBrazilianCpf(value: string | null | undefined): string {
    const digits = this.cpfDigits(value);
    if (digits.length <= 3) return digits;
    if (digits.length <= 6)
      return `${digits.slice(0, 3)}.${digits.slice(3)}`;
    if (digits.length <= 9)
      return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
  }
  formatBrazilianPhone(value: string | null | undefined): string {
    const phone = this.phoneDigits(value);
    const hasBrazilianCountryCode = /^55\d{10,11}$/.test(phone);
    const digits = hasBrazilianCountryCode ? phone.slice(2) : phone;
    if (!digits) return "";
    if (!hasBrazilianCountryCode && value?.trim().startsWith("+")) return value.trim();
    if (digits.length <= 2)
      return `(${digits}${digits.length === 2 ? ")" : ""}`;
    if (digits.length <= 11)
      return `(${digits.slice(0, 2)})${digits.slice(2)}`;
    return digits;
  }
  whatsappUrl(value: string | null | undefined): string | null {
    const digits = this.phoneDigits(value);
    const isBrazilianLocalNumber = digits.length === 10 || digits.length === 11;
    const isBrazilianInternationalNumber =
      (digits.length === 12 || digits.length === 13) &&
      digits.startsWith("55");
    if (!isBrazilianLocalNumber && !isBrazilianInternationalNumber) return null;
    const internationalNumber = isBrazilianLocalNumber
      ? `55${digits}`
      : digits;
    return `https://api.whatsapp.com/send?phone=${internationalNumber}`;
  }
  saveProfile(onboarding = false) {
    const registrationLinks = {
      participantRegistrationFormUrl:
        this.profileDraft.participantRegistrationFormUrl || "",
      participantRegistrationSheetUrl:
        this.profileDraft.participantRegistrationSheetUrl || "",
      participantRegistrationFormEditUrl:
        this.profileDraft.participantRegistrationFormEditUrl || "",
    };
    this.http
      .patch<any>(
        `${this.api}/users/me`,
        {
          name: this.profileDraft.name,
          phone: this.phoneDigits(this.profileDraft.phone),
          pixKey: this.profileDraft.pixKey,
          pixKeyType: this.profileDraft.pixKeyType,
        },
        { headers: this.headers() },
      )
      .subscribe({
        next: (r) => {
          this.profile = { ...r, ...registrationLinks };
          this.profileDraft = {
            name: r.name,
            phone: this.phoneDigits(r.phone),
            pixKey: r.pixKey || "",
            pixKeyType: r.pixKeyType || "",
            ...registrationLinks,
          };
          this.user = { ...this.user, name: r.name };
          localStorage.setItem("user", JSON.stringify(this.user));
          this.showPixOnboarding = false;
          this.successAlert("Perfil salvo", "Seus dados foram atualizados.");
        },
        error: (e) => this.showError(e, "Não foi possível salvar o perfil."),
      });
  }
  saveParticipantRegistrationLinks() {
    this.http
      .put<any>(
        `${this.api}/users/me/participant-registration-links`,
        {
          participantRegistrationFormUrl:
            this.profileDraft.participantRegistrationFormUrl.trim(),
          participantRegistrationSheetUrl:
            this.profileDraft.participantRegistrationSheetUrl.trim(),
          participantRegistrationFormEditUrl:
            this.profileDraft.participantRegistrationFormEditUrl.trim(),
        },
        { headers: this.headers() },
      )
      .subscribe({
        next: (links) => {
          this.profile = { ...this.profile, ...links };
          this.profileDraft = { ...this.profileDraft, ...links };
          this.successAlert(
            "Links salvos",
            "Os links do formulário e da planilha foram atualizados. Agora conecte sua conta Google para ativar a sincronização.",
          );
        },
        error: (e) =>
          this.showError(e, "Não foi possível salvar os links do Google Forms."),
      });
  }
  connectGoogleForms() {
    if (this.googleFormsConnecting) return;
    const popup = window.open(
      "about:blank",
      "googleFormsOAuth",
      "popup,width=620,height=760",
    );
    if (!popup) {
      this.showError(
        null,
        "Permita a abertura de janelas pop-up para conectar a conta Google.",
      );
      return;
    }
    this.googleFormsPopup = popup;
    this.googleFormsConnecting = true;
    this.http
      .post<{ authorizationUrl: string }>(
        `${this.api}/users/me/google-forms/connect`,
        {},
        { headers: this.headers() },
      )
      .subscribe({
        next: ({ authorizationUrl }) => {
          this.googleFormsConnecting = false;
          if (!authorizationUrl) {
            this.googleFormsPopup?.close();
            this.googleFormsPopup = null;
            this.showError(null, "O servidor não retornou o endereço de autorização Google.");
            return;
          }
          if (!this.googleFormsPopup || this.googleFormsPopup.closed) {
            this.googleFormsPopup = null;
            this.showError(null, "A janela de conexão foi fechada antes de iniciar a autorização.");
            return;
          }
          this.googleFormsPopup.location.href = authorizationUrl;
        },
        error: (e) => {
          this.googleFormsConnecting = false;
          this.googleFormsPopup?.close();
          this.googleFormsPopup = null;
          this.showError(
            e,
            "Não foi possível iniciar a conexão. Salve o link de edição do formulário e confirme a configuração OAuth com o administrador.",
          );
        },
      });
  }
  participantRegistrationInviteMessage(): string {
    const formUrl = String(
      this.profile?.participantRegistrationFormUrl || "",
    ).trim();
    if (!formUrl) return "";
    const coordinatorName = String(this.profile?.name || "Coordenação").trim();
    return [
      `Olá! ${coordinatorName} convida você a fazer seu pré-cadastro como participante. Preencha este formulário:`,
      formUrl,
      "",
      "Confira seus dados antes de enviar.",
      "Após o envio, sua solicitação será analisada. Se aprovada, as orientações de acesso serão enviadas para o e-mail cadastrado.",
    ].join("\n");
  }
  shareParticipantRegistrationInvite() {
    const message = this.participantRegistrationInviteMessage();
    if (!message) {
      this.showError(null, "Salve o link do formulário antes de gerar o convite.");
      return;
    }
    window.open(
      `https://api.whatsapp.com/send?text=${encodeURIComponent(message)}`,
      "_blank",
      "noopener,noreferrer",
    );
  }
  async copyParticipantRegistrationInvite() {
    const message = this.participantRegistrationInviteMessage();
    if (!message) {
      this.showError(null, "Salve o link do formulário antes de copiar o convite.");
      return;
    }
    try {
      await navigator.clipboard.writeText(message);
      this.successAlert(
        "Convite copiado",
        "A mensagem está pronta para ser colada no WhatsApp.",
      );
    } catch {
      this.showError(
        null,
        "Não foi possível copiar o convite neste navegador.",
      );
    }
  }
  updateMasterCredentials() {
    const email = this.masterCredentialEmail.trim().toLowerCase();
    const name = this.masterCredentialName.trim();
    if (name.length < 2) { this.showError(null, "Informe seu nome."); return; }
    if (!this.masterCurrentPassword) { this.showError(null, "Informe sua senha atual para confirmar a alteração."); return; }
    const passwordChanged = !!this.newPassword;
    if (passwordChanged && this.newPassword.length < 12) { this.showError(null, "A nova senha deve ter pelo menos 12 caracteres."); return; }
    if (passwordChanged && this.newPassword !== this.confirmPassword) { this.showError(null, "As novas senhas não conferem."); return; }
    if (!passwordChanged && this.confirmPassword) { this.showError(null, "Informe a nova senha antes de confirmá-la."); return; }
    this.http.patch<any>(`${this.api}/master/credentials`, { name, currentPassword: this.masterCurrentPassword, email, ...(passwordChanged ? { password: this.newPassword } : {}) }, { headers: this.headers() }).subscribe({
      next: (result) => {
        this.token = result.accessToken;
        this.user = result.user;
        this.profile = { ...this.profile, name: result.user.name, email: result.user.email };
        this.masterCredentialEmail = result.user.email;
        this.masterCredentialName = result.user.name;
        this.email = result.user.email;
        this.masterCurrentPassword = "";
        this.newPassword = "";
        this.confirmPassword = "";
        localStorage.setItem("token", this.token);
        localStorage.setItem("user", JSON.stringify(this.user));
        this.loadOwnProfile();
        this.successAlert("Perfil atualizado", passwordChanged ? "As alterações do perfil master foram salvas, incluindo a nova senha." : "O nome e/ou e-mail de acesso master foram atualizados.");
      },
      error: (e) => this.showError(e, "Não foi possível atualizar as credenciais master."),
    });
  }
  async copyPix() {
    if (!this.profile?.pixKey) return;
    try {
      await navigator.clipboard.writeText(this.profile.pixKey);
      this.successAlert(
        "Chave copiada",
        "A chave Pix foi copiada para a área de transferência.",
      );
    } catch {
      this.showError(
        null,
        "Não foi possível copiar a chave Pix neste navegador.",
      );
    }
  }
  savingEvent = false;
  saveEvent() {
    if (this.savingEvent) return;
    const date = BrazilianDateAdapter.toApi(this.date);
    const additionalDays = this.additionalExamDays.map(({ date, schedule }) => ({
      date: BrazilianDateAdapter.toApi(date), morning: schedule.morning, afternoon: schedule.afternoon,
    }));
    const dates = [date, ...additionalDays.map((day) => day.date)];
    if (additionalDays.length && (dates.some((day) => !day) || new Set(dates).size !== dates.length)) {
      this.showError(null, "Informe datas de prova válidas e diferentes para cada dia.");
      return;
    }
    this.savingEvent = true;
    const editing = !!this.editingEventId;
    const payload = {
      name: this.eventName,
      organizer: this.organizer.trim().replace(/\s+/g, " "),
      date,
      scheduleDetails: {
        ...this.scheduleDetails,
        morning: { ...this.scheduleDetails.morning },
        afternoon: { ...this.scheduleDetails.afternoon },
        additionalDays,
      },
      entryTime: this.entryTime || undefined,
      exitNormal: this.exitNormal || undefined,
      exitExtra: this.exitExtra || undefined,
      teamArrival: this.teamArrival || undefined,
      teamDeparture: this.teamDeparture || undefined,
      venueContact: this.venueContact || undefined,
      venueWhatsapp: this.venueWhatsapp || undefined,
      paymentDate: BrazilianDateAdapter.toApi(this.paymentDate),
      onlineTraining: this.onlineTraining,
      trainingLink: this.trainingLink || undefined,
    };
    const request = this.editingEventId
      ? this.http.put<any>(
          `${this.api}/events/${this.editingEventId}`,
          payload,
          { headers: this.headers() },
        )
      : this.http.post<any>(`${this.api}/events`, payload, {
          headers: this.headers(),
        });
    request.pipe(finalize(() => (this.savingEvent = false))).subscribe({
      next: (event) => {
        if (!editing) this.events = this.sortEventsByDate([event, ...this.events]);
        this.cancelEventEdit();
        if (this.selected?.id === event.id) this.refreshSelectedEvent();
        else this.load();
        this.successAlert(
          editing ? "Evento atualizado" : "Evento cadastrado",
          `“${event.name}” foi salvo com sucesso.`,
        );
      },
      error: (e) => this.showError(e, "Não foi possível salvar o evento."),
    });
  }
  editEvent(event: any) {
    this.editingEventId = event.id;
    this.eventName = event.name;
    this.organizer = event.organizer || "";
    this.date = BrazilianDateAdapter.fromApi(event.date);
    this.scheduleDetails = this.normalizeEventScheduleDetails(
      event.scheduleDetails,
    );
    this.additionalExamDays = (event.scheduleDetails?.additionalDays ?? []).map((day: any) => ({
      date: BrazilianDateAdapter.fromApi(day.date),
      schedule: this.normalizeEventScheduleDetails(day),
    }));
    this.entryTime = event.entryTime || "";
    this.exitNormal = event.exitNormal || "";
    this.exitExtra = event.exitExtra || "";
    this.teamArrival = event.teamArrival || "";
    this.teamDeparture = event.teamDeparture || "";
    this.venueContact = event.venueContact || "";
    this.venueWhatsapp = event.venueWhatsapp || "";
    this.paymentDate = BrazilianDateAdapter.fromApi(event.paymentDate);
    this.onlineTraining = !!event.onlineTraining;
    this.trainingLink = event.trainingLink || "";
    this.showCreate = true;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  cancelEventEdit() {
    this.showCreate = false;
    this.editingEventId = null;
    this.eventName = "";
    this.organizer = "";
    this.date = null;
    this.additionalExamDays = [];
    this.scheduleDetails = this.normalizeEventScheduleDetails();
    this.entryTime = "";
    this.exitNormal = "";
    this.exitExtra = "";
    this.teamArrival = "";
    this.teamDeparture = "";
    this.venueContact = "";
    this.venueWhatsapp = "";
    this.paymentDate = null;
    this.onlineTraining = false;
    this.trainingLink = "";
  }
  async deleteEvent(event: any) {
    const confirmation = await Swal.fire({
      icon: "warning",
      title: "Excluir evento?",
      text: `${event.name} e todos os dados relacionados serão removidos.`,
      showCancelButton: true,
      confirmButtonText: "Excluir evento",
      cancelButtonText: "Cancelar",
      customClass: { confirmButton: "confirm-danger" },
    });
    if (!confirmation.isConfirmed) return;
    this.http
      .delete(`${this.api}/events/${event.id}`, { headers: this.headers() })
      .subscribe({
        next: () => {
          if (this.selected?.id === event.id) {
            this.selected = null;
            this.dashboard = null;
          }
          this.load();
          this.successAlert("Evento excluído", `${event.name} foi removido.`);
        },
        error: (e) => this.showError(e, "Não foi possível excluir o evento."),
      });
  }
  openEvent(event: any) {
    this.selected = event;
    this.activeSection = "operations";
    if (this.pendingCrudSection) this.scrollToCrud(this.pendingCrudSection);
    this.dashboard = null;
    this.loadingDashboard = true;
    this.dashboardLoadError = false;
    localStorage.setItem("selectedEventId", event.id);
    this.loadMailbags();
    if (this.user?.role === "COORDENADOR") this.loadNotifications();
    this.http
      .get<any>(`${this.api}/events/${event.id}/dashboard`, {
        headers: this.headers(),
      })
      .subscribe({
        next: (r) => {
          if (this.selected?.id !== event.id) return;
          this.dashboard = r;
          this.loadingDashboard = false;
          this.dashboardLoadError = false;
        },
        error: (e) => {
          if (this.selected?.id !== event.id) return;
          this.loadingDashboard = false;
          this.dashboardLoadError = true;
          this.showError(e, "Não foi possível abrir o painel do evento.");
        },
      });
  }
  refreshSelectedEvent() {
    const eventId = this.selected?.id;
    if (!eventId) {
      this.load();
      return;
    }
    this.http
      .get<any[]>(`${this.api}/events`, { headers: this.headers() })
      .subscribe({
        next: (events) => {
          if (this.selected?.id !== eventId) {
            this.reconcileEvents(events);
            return;
          }
          this.reconcileEvents(events);
          const updatedEvent = this.events.find((event) => event.id === eventId);
          if (!updatedEvent) {
            this.selected = null;
            this.dashboard = null;
            localStorage.removeItem("selectedEventId");
            return;
          }
          this.loadMailbags();
          if (this.user?.role === "COORDENADOR") this.loadNotifications();
          this.http
            .get<any>(`${this.api}/events/${eventId}/dashboard`, {
              headers: this.headers(),
            })
            .subscribe({
              next: (dashboard) => {
                if (this.selected?.id === eventId) {
                  this.dashboard = dashboard;
                  this.loadingDashboard = false;
                  this.dashboardLoadError = false;
                }
              },
              error: (e) => {
                if (this.selected?.id === eventId) {
                  this.loadingDashboard = false;
                  this.dashboardLoadError = true;
                  this.showError(e, "Não foi possível atualizar o resumo do evento.");
                }
              },
            });
        },
        error: (e) => this.showError(e, "Não foi possível atualizar os dados do evento."),
      });
  }
  closeOperation() {
    this.pendingCrudSection = null;
    this.selected = null;
    this.dashboard = null;
    this.loadingDashboard = false;
    localStorage.removeItem("selectedEventId");
  }
  participantAssignmentLabel(participant: any) {
    if (this.isAssistant(participant))
      return this.assistantFloorLabel(this.assistantFor(participant));
    const assignment = participant.assignments?.[0];
    if (!assignment) return "Sem ambiente associado";
    const spaceId = assignment.spaceId || assignment.space?.id;
    for (const venue of this.selected?.venues || [])
      for (const building of venue.buildings || [])
        for (const floor of building.floors || [])
          for (const space of this.floorSpaces(floor))
            if (space.id === spaceId)
              return `${venue.name} · ${building.name} · ${floor.name} · ${space.name}`;
    const space = assignment.space;
    return space?.floor
      ? `${space.floor.venue?.name || ""} · ${space.floor.building?.name || "Prédio A"} · ${space.floor.name} · ${space.name}`
      : space?.name || "Ambiente associado";
  }
  participantsAtSpace(space: any) {
    return (this.selected?.participations || [])
      .filter((p: any) =>
        (p.assignments || []).some(
          (a: any) => a.spaceId === space.id || a.space?.id === space.id,
        ),
      )
      .map((p: any) => {
        const a = p.assignments.find(
          (x: any) => x.spaceId === space.id || x.space?.id === space.id,
        );
        return {
          assignmentId: a?.id,
          participationId: p.id,
          userId: p.userId,
          user: p.user,
          name: p.user?.name || "Membro da equipe",
          function: a?.function?.name || "Função não informada",
          arrivalTime: a?.arrivalTime,
          additionalTime: a?.additionalTime === true,
          additionalPayAmount: Number(a?.additionalPayAmount) || 0,
        };
      });
  }
  unassignedParticipants() {
    return (this.selected?.participations || []).filter(
      (p: any) => !(p.assignments || []).length && !this.isAssistant(p),
    );
  }
  spaceParticipantsLabel(space: any) {
    return this.participantsAtSpace(space)
      .map((participant: any) => participant.name)
      .join(", ");
  }
  participantSpaceIdFor(participant: any) {
    const assignment = participant.assignments?.[0];
    return assignment?.spaceId || assignment?.space?.id || "";
  }
  spaceAssignedCount(space: any) {
    return new Set(
      (this.selected?.participations || [])
        .filter((participant: any) =>
          (participant.assignments || []).some(
            (assignment: any) =>
              assignment.spaceId === space.id ||
              assignment.space?.id === space.id,
          ),
        )
        .map((participant: any) => participant.id || participant.userId),
    ).size;
  }
  spaceStudentOccupancy(space: any) {
    return (
      Number(space.studentsPresent || 0) +
      Number(space.studentsAbsent || 0) +
      Number(space.studentsIncluded || 0) -
      Number(space.studentsTransferred || 0)
    );
  }
  spaceCapacityExceeded(space: any) {
    return (
      Number(space.studentCapacity || 0) > 0 &&
      this.spaceStudentOccupancy(space) > Number(space.studentCapacity)
    );
  }
  buildingAllocationSummary(building: any) {
    const spaces = (building.floors || []).flatMap((floor: any) =>
      this.floorSpaces(floor).filter(
        (space: any) => space.type !== "SALA_COORDENACAO",
      ),
    );
    const needed = spaces.reduce(
      (total: number, space: any) => total + Number(space.requiredStaff || 0),
      0,
    );
    const assigned = spaces.reduce(
      (total: number, space: any) => total + this.spaceAssignedCount(space),
      0,
    );
    return `${assigned}/${needed} alocados`;
  }
  floorAllocationSummary(floor: any) {
    const spaces = this.floorSpaces(floor).filter(
      (space: any) => space.type !== "SALA_COORDENACAO",
    );
    const needed = spaces.reduce(
      (total: number, space: any) => total + Number(space.requiredStaff || 0),
      0,
    );
    const assigned = spaces.reduce(
      (total: number, space: any) => total + this.spaceAssignedCount(space),
      0,
    );
    return `${assigned}/${needed} alocados`;
  }
  fullLocationCode(...parts: any[]) {
    return parts
      .map((part) => part?.code)
      .filter(Boolean)
      .join("-");
  }
  spaceTypeLabel(type: string | null | undefined) {
    if (!type) return "Tipo não definido";
    return (
      (
        {
          SALA: "Sala",
          CORREDOR: "Corredor",
          BANHEIRO: "Banheiro",
          SALA_COORDENACAO: "Sala de coordenação",
          ANDAR: "Andar",
        } as Record<string, string>
      )[type] || type
    );
  }
  spaceAllocationStatusLabel(status: string) {
    return (
      (
        {
          EMPTY: "Sem alocação",
          PARTIAL: "Parcial",
          COMPLETE: "Completo",
        } as Record<string, string>
      )[status] || status
    );
  }
  editParticipant(participant: any) {
    const assignment = participant.assignments?.[0];
    this.participantPanelExpanded[participant.userId] = true;
    this.editingParticipantId = participant.userId;
    this.editingParticipantName = participant.user?.name || "";
    this.editingParticipantCpf = participant.user?.cpf || "";
    this.editingParticipantEmail = participant.user?.email || "";
    this.editingParticipantPhone = participant.user?.phone || "";
    this.editingParticipantPixKey = participant.user?.pixKey || "";
    this.editingParticipantPixKeyType = participant.user?.pixKeyType || "";
    this.editingParticipantSpaceId = this.participantSpaceIdFor(participant);
    this.editingParticipantFunctionId =
      assignment?.functionId || assignment?.function?.id || "";
    const hasCompatibleFunction = this.functionsForSpace(
      this.editingParticipantSpaceId,
    ).some((fn: any) => fn.id === this.editingParticipantFunctionId);
    if (!hasCompatibleFunction) {
      this.editingParticipantFunctionId = "";
      this.editingParticipantAdditionalTime = false;
      this.editingParticipantAdditionalPayAmount = null;
    } else {
      this.editingParticipantAdditionalTime =
        assignment?.additionalTime === true &&
        this.spaceHasAdditionalTime(this.editingParticipantSpaceId);
      this.editingParticipantAdditionalPayAmount =
        this.editingParticipantAdditionalTime &&
        assignment?.additionalPayAmount !== null &&
        assignment?.additionalPayAmount !== undefined
          ? Number(assignment.additionalPayAmount)
          : null;
    }
    const assistant = this.assistantFor(participant);
    this.editingParticipantFloorIds = assistant?.allFloors
      ? []
      : assistant?.floorIds?.length
        ? [...assistant.floorIds]
        : assistant?.floor?.id
          ? [assistant.floor.id]
          : [];
    this.editingParticipantAllFloors = assistant?.allFloors === true;
    this.editingParticipantArrivalTime = assignment?.arrivalTime || "";
  }
  participantPixDisplay(participant: any): string {
    const pixKey = String(participant?.pixKey || "").trim();
    if (!pixKey) return "Não informada";
    const pixKeyType = String(participant?.pixKeyType || "").trim();
    return pixKeyType ? `${pixKeyType}: ${pixKey}` : pixKey;
  }
  async copyPixKey(participant: any) {
    const pixKey = String(participant.user?.pixKey || "").trim();
    if (!pixKey) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(pixKey);
      } else {
        const input = document.createElement("textarea");
        input.value = pixKey;
        input.style.position = "fixed";
        input.style.opacity = "0";
        document.body.appendChild(input);
        input.select();
        const copied = document.execCommand("copy");
        input.remove();
        if (!copied) throw new Error("Clipboard indisponível");
      }
      void Swal.fire({
        toast: true,
        position: "top-end",
        icon: "success",
        title: "Chave Pix copiada",
        showConfirmButton: false,
        timer: 1800,
        timerProgressBar: true,
      });
    } catch {
      this.showError(null, "Não foi possível copiar a chave Pix.");
    }
  }
  cancelEditParticipant() {
    this.editingParticipantId = null;
    this.editingParticipantName = "";
    this.editingParticipantCpf = "";
    this.editingParticipantEmail = "";
    this.editingParticipantPhone = "";
    this.editingParticipantPixKey = "";
    this.editingParticipantPixKeyType = "";
    this.editingParticipantSpaceId = "";
    this.editingParticipantFunctionId = "";
    this.editingParticipantAdditionalTime = false;
    this.editingParticipantAdditionalPayAmount = null;
    this.editingParticipantFloorIds = [];
    this.editingParticipantAllFloors = false;
    this.editingParticipantArrivalTime = "";
  }
  saveParticipant(participant: any) {
    if (
      this.isAssistant(participant) &&
      !this.editingParticipantAllFloors &&
      !this.editingParticipantFloorIds.length
    ) {
      this.showError(null, "Selecione um ou mais andares de atuação.");
      return;
    }
    if (
      this.editingParticipantAdditionalTime &&
      (this.editingParticipantAdditionalPayAmount === null ||
        !Number.isFinite(Number(this.editingParticipantAdditionalPayAmount)) ||
        Number(this.editingParticipantAdditionalPayAmount) < 0)
    ) {
      this.showError(null, "Informe um valor válido para o adicional.");
      return;
    }
    this.http
      .put<any>(
        `${this.api}/events/${this.selected.id}/participants/${participant.userId}`,
        {
          name: this.editingParticipantName.trim(),
          email: this.editingParticipantEmail.trim(),
          cpf: this.cpfDigits(this.editingParticipantCpf),
          phone: this.editingParticipantPhone.trim(),
          pixKey: this.editingParticipantPixKey.trim(),
          pixKeyType: this.editingParticipantPixKeyType,
          spaceId: this.editingParticipantSpaceId,
          functionId: this.editingParticipantFunctionId,
          additionalTime: this.editingParticipantAdditionalTime,
          additionalPayAmount: this.editingParticipantAdditionalPayAmount,
          arrivalTime: this.editingParticipantArrivalTime || "",
          floorId: this.editingParticipantAllFloors
            ? ""
            : this.editingParticipantFloorIds[0] || "",
          floorIds: this.editingParticipantAllFloors
            ? []
            : this.editingParticipantFloorIds,
          allFloors: this.editingParticipantAllFloors,
        },
        { headers: this.headers() },
      )
      .subscribe({
        next: (r) => {
          participant.user = r.user;
          participant.assignments = r.participation.assignments;
          this.cancelEditParticipant();
          this.refreshSelectedEvent();
          this.successAlert(
            "Membro da equipe atualizado",
            `${r.user.name} e seus dados foram atualizados.`,
          );
        },
        error: (e) =>
          this.showError(e, "Não foi possível atualizar o membro da equipe."),
      });
  }
  async deleteParticipant(participant: any) {
    const confirmation = await Swal.fire({
      icon: "warning",
      title: "Remover membro da equipe?",
      text: `${participant.user?.name || "Membro da equipe"} será removido deste evento e suas alocações serão apagadas. A conta continuará ativa.`,
      showCancelButton: true,
      confirmButtonText: "Remover do evento",
      cancelButtonText: "Cancelar",
      customClass: { confirmButton: "confirm-danger" },
    });
    if (!confirmation.isConfirmed) return;
    this.http
      .delete(
        `${this.api}/events/${this.selected.id}/participants/${participant.userId}`,
        { headers: this.headers() },
      )
      .subscribe({
        next: () => {
          this.selected.participations = this.selected.participations.filter(
            (p: any) => p.userId !== participant.userId,
          );
          this.refreshSelectedEvent();
          this.successAlert(
            "Membro da equipe removido",
            `${participant.user?.name || "Membro da equipe"} foi removido deste evento.`,
          );
        },
        error: (e) =>
          this.showError(e, "Não foi possível remover o membro da equipe."),
      });
  }
  async deleteParticipantData(participant: any) {
    const confirmation = await Swal.fire({ icon: "warning", title: "Excluir dados solicitados?", text: `${participant.user?.name || "Membro da equipe"} solicitou a exclusão dos dados pessoais. Eles serão removidos dos eventos sob sua coordenação.`, showCancelButton: true, confirmButtonText: "Excluir dados", cancelButtonText: "Cancelar", customClass: { confirmButton: "confirm-danger" } });
    if (!confirmation.isConfirmed) return;
    this.http.delete<any>(`${this.api}/privacy/participants/${participant.userId}`, { headers: this.headers() }).subscribe({ next: () => { this.refreshSelectedEvent(); this.successAlert("Dados removidos", "Os dados foram removidos dos eventos sob sua coordenação."); }, error: (e) => this.showError(e, "Não foi possível processar o pedido de exclusão.") });
  }
  loadParticipantRoster() {
    this.loadingParticipantRoster = true;
    this.rosterLoadError = false;
    this.loadRegistrationRequests();
    this.http
      .get<any[]>(`${this.api}/participants`, { headers: this.headers() })
      .subscribe({
        next: (participants) => {
          this.participantRoster = participants;
          this.loadingParticipantRoster = false;
        },
        error: (e) => {
          this.loadingParticipantRoster = false;
          this.rosterLoadError = true;
          this.showError(e, "Não foi possível carregar sua lista de participantes.");
        },
      });
  }
  get pendingRegistrationRequestCount() {
    return this.registrationRequests.filter(
      (request) => request.status === "PENDING",
    ).length;
  }
  loadRegistrationRequests() {
    this.loadingRegistrationRequests = true;
    this.registrationLoadError = false;
    this.http
      .get<any[]>(`${this.api}/participants/registration-requests`, {
        headers: this.headers(),
      })
      .subscribe({
        next: (requests) => {
          this.registrationRequests = requests;
          this.loadingRegistrationRequests = false;
        },
        error: (e) => {
          this.loadingRegistrationRequests = false;
          this.registrationLoadError = true;
          this.showError(e, "Não foi possível carregar as solicitações de cadastro.");
        },
      });
  }
  async approveParticipantRegistration(request: any) {
    const confirmation = await Swal.fire({
      icon: "question",
      title: `Aprovar o cadastro de ${request.name}?`,
      text: "A aprovação adicionará a pessoa à sua lista de participantes. O acesso ao sistema é reservado para coordenadores, assistentes da coordenação e master.",
      showCancelButton: true,
      confirmButtonText: "Aprovar cadastro",
      cancelButtonText: "Cancelar",
    });
    if (!confirmation.isConfirmed) return;
    this.http
      .post<any>(
        `${this.api}/participants/registration-requests/${request.id}/approve`,
        {},
        { headers: this.headers() },
      )
      .subscribe({
        next: (result) => {
          this.loadParticipantRoster();
          this.successAlert(
            "Cadastro aprovado",
            result.createdAccount
              ? "A pessoa foi adicionada à sua lista de participantes. O acesso ao sistema só será liberado se for designada assistente da coordenação."
              : "A conta existente foi adicionada à sua lista de participantes. O acesso ao sistema permanece restrito a assistentes designados.",
          );
        },
        error: (e) =>
          this.showError(e, "Não foi possível aprovar a solicitação."),
      });
  }
  async rejectParticipantRegistration(request: any) {
    const confirmation = await Swal.fire({
      icon: "warning",
      title: `Rejeitar o cadastro de ${request.name}?`,
      text: "Nenhuma conta será criada e sua lista de participantes não será alterada.",
      showCancelButton: true,
      confirmButtonText: "Rejeitar",
      cancelButtonText: "Cancelar",
    });
    if (!confirmation.isConfirmed) return;
    this.http
      .post<any>(
        `${this.api}/participants/registration-requests/${request.id}/reject`,
        {},
        { headers: this.headers() },
      )
      .subscribe({
        next: () => {
          this.registrationRequests = this.registrationRequests.filter(
            (entry) => entry.id !== request.id,
          );
          this.successAlert(
            "Solicitação rejeitada",
            "Nenhuma conta foi criada para este cadastro.",
          );
        },
        error: (e) =>
          this.showError(e, "Não foi possível rejeitar a solicitação."),
      });
  }
  retryRegistrationNotification(request: any) {
    this.http
      .post<any>(
        `${this.api}/participants/registration-requests/${request.id}/retry-notification`,
        {},
        { headers: this.headers() },
      )
      .subscribe({
        next: (result) => {
          if (result.sent) {
            request.coordinatorNotificationError = null;
            this.successAlert("Aviso enviado", "A notificação foi reenviada.");
          } else {
            this.showError(null, result.message || "Não foi possível reenviar o aviso.");
          }
        },
        error: (e) =>
          this.showError(e, "Não foi possível reenviar o aviso."),
      });
  }
  loadParticipantDirectory() {
    this.loadingParticipantDirectory = true;
    this.directoryLoadError = false;
    this.http.get<DirectoryParticipant[]>(`${this.api}/participants/directory`, { headers: this.headers() }).subscribe({
      next: (participants) => {
        this.participantDirectory = participants;
        this.loadingParticipantDirectory = false;
      },
      error: () => {
        this.directoryLoadError = true;
        this.loadingParticipantDirectory = false;
      },
    });
  }
  get externalParticipants() {
    const own = new Set(this.participantRoster.map((participant) => participant.id));
    return this.participantDirectory.filter((participant) => !own.has(participant.id));
  }
  get filteredExternalParticipants() {
    const query = this.participantRosterSearch.trim().toLocaleLowerCase("pt-BR");
    return this.externalParticipants.filter((participant) => participant.name.toLocaleLowerCase("pt-BR").includes(query));
  }
  get filteredParticipantRoster() {
    const query = this.participantRosterSearch.trim().toLocaleLowerCase("pt-BR");
    if (!query) return this.participantRoster;
    return this.participantRoster.filter((participant) =>
      [
        participant.name,
        participant.email,
        participant.cpf,
        participant.phone,
        participant.pixKey,
      ].some((value) =>
        String(value || "")
          .toLocaleLowerCase("pt-BR")
          .includes(query),
      ),
    );
  }
  loadCoordinatorFunctions() {
    this.loadingCoordinatorFunctions = true;
    this.functionsLoadError = false;
    this.http
      .get<any[]>(`${this.api}/functions`, { headers: this.headers() })
      .subscribe({
        next: (functions) => {
          this.coordinatorFunctions = functions;
          this.loadingCoordinatorFunctions = false;
        },
        error: (e) => {
          this.loadingCoordinatorFunctions = false;
          this.functionsLoadError = true;
          this.showError(e, "Não foi possível carregar o catálogo de funções.");
        },
      });
  }
  createCoordinatorFunction() {
    const name = this.newCoordinatorFunctionName.trim();
    if (!name) return;
    this.http
      .post<any>(
        `${this.api}/functions`,
        { name, spaceType: this.newCoordinatorFunctionSpaceType },
        { headers: this.headers() },
      )
      .subscribe({
        next: (fn) => {
          this.coordinatorFunctions = [...this.coordinatorFunctions, fn];
          this.newCoordinatorFunctionName = "";
          this.newCoordinatorFunctionSpaceType = "SALA";
          this.successAlert("Função adicionada", `${fn.name} está no catálogo geral.`);
        },
        error: (e) =>
          this.showError(e, "Não foi possível adicionar a função ao catálogo."),
      });
  }
  async editCoordinatorFunction(fn: any) {
    const values = await this.formPopup(`Editar função ${fn.name}`, [
      {
        name: "name",
        label: "Nome da função",
        type: "text",
        value: fn.name,
        required: true,
      },
      {
        name: "spaceType",
        label: "Tipo de ambiente ou escopo",
        type: "select",
        value: fn.spaceType || "SALA",
        required: true,
        options: [
          { value: "SALA", label: "Sala" },
          { value: "BANHEIRO", label: "Banheiro" },
          { value: "CORREDOR", label: "Corredor" },
          { value: "SALA_COORDENACAO", label: "Sala de coordenação" },
          { value: "ANDAR", label: "Andar (escopo de atuação)" },
        ],
      },
    ]);
    if (!values) return;
    this.saveCoordinatorFunction(fn, values.name, values.spaceType);
  }
  saveCoordinatorFunction(fn: any, name: string, spaceType: string) {
    const normalizedName = name.trim();
    if (!normalizedName) return;
    this.http
      .put<any>(
        `${this.api}/functions/${fn.id}`,
        {
          name: normalizedName,
          spaceType,
        },
        { headers: this.headers() },
      )
      .subscribe({
        next: (updated) => {
          this.coordinatorFunctions = this.coordinatorFunctions.map(
            (entry) => (entry.id === updated.id ? updated : entry),
          );
          this.successAlert(
            "Função atualizada",
            `${updated.name} foi atualizada no catálogo geral.`,
          );
        },
        error: (e) =>
          this.showError(e, "Não foi possível atualizar a função."),
      });
  }
  async toggleCoordinatorFunction(fn: any) {
    const confirmation = await Swal.fire({
      icon: fn.active ? "warning" : "question",
      title: fn.active
        ? "Desativar função em todos os eventos?"
        : "Reativar função em todos os eventos?",
      text: fn.active
        ? `${fn.name} será desativada no catálogo permanente e em todos os eventos existentes. As alocações já registradas serão preservadas.`
        : `${fn.name} será reativada no catálogo permanente e em todos os eventos associados.`,
      showCancelButton: true,
      confirmButtonText: fn.active ? "Desativar" : "Reativar",
      cancelButtonText: "Cancelar",
      customClass: { confirmButton: fn.active ? "confirm-danger" : "" },
    });
    if (!confirmation.isConfirmed) return;
    const request = fn.active
      ? this.http.delete<any>(`${this.api}/functions/${fn.id}`, {
          headers: this.headers(),
        })
      : this.http.put<any>(
          `${this.api}/functions/${fn.id}`,
          { active: true },
          { headers: this.headers() },
        );
    request.subscribe({
      next: (updated) => {
        this.coordinatorFunctions = this.coordinatorFunctions.map((entry) =>
          entry.id === fn.id ? { ...entry, active: updated.active } : entry,
        );
        this.successAlert(
          fn.active ? "Função desativada" : "Função reativada",
          `${fn.name} foi atualizada no catálogo permanente e nos eventos.`,
        );
      },
      error: (e) =>
        this.showError(e, "Não foi possível atualizar o status da função."),
    });
  }
  editRosterParticipant(participant: any) {
    this.rosterPanelExpanded[participant.id] = true;
    this.editingRosterParticipantId = participant.id;
    this.editingRosterParticipantName = participant.name || "";
    this.editingRosterParticipantCpf = participant.cpf || "";
    this.editingRosterParticipantEmail = participant.email || "";
    this.editingRosterParticipantPhone = participant.phone || "";
    this.editingRosterParticipantPixKey = participant.pixKey || "";
    this.editingRosterParticipantPixKeyType = participant.pixKeyType || "";
  }
  cancelEditRosterParticipant() {
    this.editingRosterParticipantId = null;
    this.editingRosterParticipantName = "";
    this.editingRosterParticipantCpf = "";
    this.editingRosterParticipantEmail = "";
    this.editingRosterParticipantPhone = "";
    this.editingRosterParticipantPixKey = "";
    this.editingRosterParticipantPixKeyType = "";
  }
  saveRosterParticipant(participant: any) {
    this.http
      .put<any>(
        `${this.api}/participants/${participant.id}`,
        {
          name: this.editingRosterParticipantName.trim(),
          email: this.editingRosterParticipantEmail.trim(),
          cpf: this.cpfDigits(this.editingRosterParticipantCpf),
          phone: this.editingRosterParticipantPhone.trim(),
          pixKey: this.editingRosterParticipantPixKey.trim(),
          pixKeyType: this.editingRosterParticipantPixKeyType,
        },
        { headers: this.headers() },
      )
      .subscribe({
        next: (updated) => {
          this.participantRoster = this.participantRoster
            .map((entry) =>
              entry.id === updated.id
                ? { ...entry, ...updated }
                : entry,
            )
            .sort((first, second) =>
              String(first.name).localeCompare(String(second.name), "pt-BR"),
            );
          this.cancelEditRosterParticipant();
          this.successAlert(
            "Cadastro atualizado",
            `Os dados de ${updated.name} foram atualizados.`,
          );
        },
        error: (e) =>
          this.showError(e, "Não foi possível editar o cadastro do participante."),
      });
  }
  async addRosterParticipant() {
    const values = await this.formPopup("Adicionar participante à lista", [
      { name: "name", label: "Nome completo", required: true },
      {
        name: "cpf",
        label: "CPF",
        placeholder: "000.000.000-00",
        inputmode: "numeric",
        maxlength: 14,
      },
      { name: "email", label: "E-mail", type: "email", required: true },
      {
        name: "phone",
        label: "WhatsApp",
        type: "tel",
        placeholder: "(21) 99999-9999",
      },
      {
        name: "pixKeyType",
        label: "Tipo de chave Pix",
        type: "select",
        placeholder: "Sem chave Pix",
        options: [
          { value: "CPF", label: "CPF" },
          { value: "CNPJ", label: "CNPJ" },
          { value: "EMAIL", label: "E-mail" },
          { value: "TELEFONE", label: "Telefone" },
          { value: "ALEATORIA", label: "Aleatória" },
        ],
      },
      { name: "pixKey", label: "Chave Pix" },
    ]);
    if (!values) return;
    this.http
      .post<any>(
        `${this.api}/participants`,
        { ...values, cpf: this.cpfDigits(values.cpf) },
        { headers: this.headers() },
      )
      .subscribe({
        next: (result) => {
          const previous = this.participantRoster.find(
            (participant) => participant.id === result.participant.id,
          );
          this.participantRoster = [
            ...this.participantRoster.filter(
              (participant) => participant.id !== result.participant.id,
            ),
            {
              ...previous,
              ...result.participant,
              participations: previous?.participations || [],
            },
          ].sort((first, second) =>
            String(first.name).localeCompare(String(second.name), "pt-BR"),
          );
          this.successAlert(
            "Participante adicionado",
            result.createdAccount
              ? `${result.participant.name} está disponível para os eventos. O acesso ao sistema só será liberado se for designado assistente da coordenação.`
              : `${result.participant.name} está disponível para os eventos.`,
          );
        },
        error: (e) =>
          this.showError(e, "Não foi possível adicionar o participante à lista."),
      });
  }
  async removeRosterParticipant(participant: any) {
    const confirmation = await Swal.fire({
      icon: "warning",
      title: "Remover da lista de participantes?",
      text: `${participant.name} deixará de aparecer nas novas alocações. A conta e o histórico nos eventos não serão apagados.`,
      showCancelButton: true,
      confirmButtonText: "Remover da lista",
      cancelButtonText: "Cancelar",
      customClass: { confirmButton: "confirm-danger" },
    });
    if (!confirmation.isConfirmed) return;
    this.http
      .delete(`${this.api}/participants/${participant.id}`, {
        headers: this.headers(),
      })
      .subscribe({
        next: () => {
          this.participantRoster = this.participantRoster.filter(
            (entry) => entry.id !== participant.id,
          );
          this.successAlert(
            "Participante removido",
            `${participant.name} foi removido da sua lista.`,
          );
        },
        error: (e) =>
          this.showError(e, "Não foi possível remover o participante da lista."),
      });
  }
  async inviteParticipant() {
    const event = this.selected;
    if (!event || this.sendingParticipantInvitation) return;
    this.sendingParticipantInvitation = true;
    try {
      const participants = await firstValueFrom(this.http.get<DirectoryParticipant[]>(
        `${this.api}/participants/directory`, { headers: this.headers() },
      ));
      if (this.selected?.id !== event.id) return;
      const unavailable = new Set([
        ...this.participantRoster.map((participant) => participant.id),
        ...(event.participations || []).map((entry: any) => entry.userId),
      ]);
      const options = participants.filter((person) => !unavailable.has(person.id));
      if (!options.length) {
        await Swal.fire({ icon: "info", title: "Nenhum participante disponível para convite", confirmButtonText: "Entendi" });
        return;
      }
      const result = await Swal.fire<string>({
        title: "Convidar por WhatsApp",
        text: event.name,
        input: "select",
        inputLabel: "Participante",
        inputPlaceholder: "Selecione pelo nome",
        inputOptions: new Map(options.map((person) => [
          person.id, [person.name, ...person.contests.map((contest) => contest.name)].join(" · "),
        ])),
        inputValidator: (value) => value ? undefined : "Selecione um participante.",
        confirmButtonText: "Enviar convite",
        cancelButtonText: "Cancelar",
        showCancelButton: true,
      });
      if (!result.isConfirmed || !result.value || this.selected?.id !== event.id) return;
      await firstValueFrom(this.http.post(
        `${this.api}/events/${event.id}/participant-invitations`,
        { participantId: result.value },
        { headers: this.headers() },
      ));
      this.successAlert("Convite enviado", "Os dados ficarão disponíveis na equipe após a confirmação do participante.");
    } catch (error) {
      this.showError(error, "Não foi possível enviar o convite.");
    } finally {
      this.sendingParticipantInvitation = false;
      this.changeDetector.markForCheck();
    }
  }

  async addParticipant() {
    const alreadyAllocated = new Set(
      (this.selected.participations || [])
        .filter((entry: any) => entry.assignments?.length)
        .map((entry: any) => entry.userId),
    );
    const roster = new Map(this.participantRoster.map((person) => [person.id, person]));
    for (const entry of this.selected.participations || []) {
      if (entry.user && !roster.has(entry.userId)) {
        roster.set(entry.userId, entry.user);
      }
    }
    const rosterOptions = [...roster.values()].filter(
      (participant) => !alreadyAllocated.has(participant.id),
    );
    if (!rosterOptions.length) {
      void Swal.fire({
        icon: "info",
        title: "Nenhum participante disponível",
        text: this.participantRoster.length
          ? "Todos os participantes da lista já estão alocados neste evento."
          : "Cadastre uma pessoa em Participantes ou envie um convite pelo WhatsApp.",
        confirmButtonText: "Entendi",
      });
      return;
    }
    if (!this.assignableSpaces.length) {
      void Swal.fire({
        icon: "warning",
        title: "Nenhum ambiente disponível para alocação",
        text: "Cadastre um ambiente diferente de sala de coordenação antes de alocar participantes.",
        confirmButtonText: "Entendi",
      });
      return;
    }
    const options = rosterOptions
      .map(
        (participant) =>
          `<option value="${this.escapePopupHtml(participant.id)}">${this.escapePopupHtml(participant.name)} · ${this.escapePopupHtml(participant.email)}</option>`,
      )
      .join("");
    const spaces = this.assignableSpaces
      .map(
        (space: any) =>
          `<option value="${this.escapePopupHtml(space.id)}">${this.escapePopupHtml(`${space.venue} · ${space.building} · ${space.floor} · ${space.name} (${this.spaceTypeLabel(space.type)})`)}</option>`,
      )
      .join("");
    const result = await Swal.fire<Record<string, string>>({
      title: "Alocar participante no evento",
      html: `<div class="swal-form-fields">
        <label class="swal-form-label" for="roster-search">Buscar participante</label>
        <input id="roster-search" class="swal2-input" type="search" placeholder="Nome ou e-mail">
        <label class="swal-form-label" for="roster-participant">Participante</label>
        <select id="roster-participant" class="swal2-select"><option value="">Selecione</option>${options}</select>
        <label class="swal-form-label" for="roster-space">Unidade, prédio, andar e ambiente</label>
        <select id="roster-space" class="swal2-select"><option value="">Selecione o espaço</option>${spaces}</select>
        <label class="swal-form-label" for="roster-function">Função compatível com o ambiente</label>
        <select id="roster-function" class="swal2-select"><option value="">Selecione primeiro o ambiente</option></select>
      </div>`,
      customClass: {
        popup: "swal-form-popup",
        confirmButton: "save-action",
        cancelButton: "cancel-action",
      },
      showCancelButton: true,
      confirmButtonText: "Alocar",
      cancelButtonText: "Cancelar",
      focusConfirm: false,
      didOpen: () => {
        const search =
          document.querySelector<HTMLInputElement>("#roster-search");
        const select =
          document.querySelector<HTMLSelectElement>("#roster-participant");
        const spaceSelect =
          document.querySelector<HTMLSelectElement>("#roster-space");
        const functionSelect =
          document.querySelector<HTMLSelectElement>("#roster-function");
        const updateFunctions = () => {
          if (!functionSelect) return;
          const currentValue = functionSelect.value;
          const selectedSpace = this.assignableSpaces.find(
            (space: any) => space.id === spaceSelect?.value,
          );
          const compatibleFunctions = selectedSpace
            ? this.activeFunctions.filter(
                (fn: any) =>
                  fn.coordinatorFunction?.spaceType === selectedSpace.type,
              )
            : [];
          functionSelect.innerHTML = `<option value="">${selectedSpace ? "Selecione a função" : "Selecione primeiro o ambiente"}</option>${compatibleFunctions
            .map(
              (fn: any) =>
                `<option value="${this.escapePopupHtml(fn.id)}">${this.escapePopupHtml(fn.name)}</option>`,
            )
            .join("")}`;
          if (
            compatibleFunctions.some((fn: any) => fn.id === currentValue)
          )
            functionSelect.value = currentValue;
          else if (selectedSpace && !compatibleFunctions.length)
            functionSelect.innerHTML =
              '<option value="">Nenhuma função compatível neste evento</option>';
        };
        spaceSelect?.addEventListener("change", updateFunctions);
        updateFunctions();
        search?.focus();
        search?.addEventListener("input", () => {
          const query = search.value.trim().toLocaleLowerCase("pt-BR");
          Array.from(select?.options || []).forEach((option, index) => {
            if (index > 0)
              option.hidden = !option.text
                .toLocaleLowerCase("pt-BR")
                .includes(query);
          });
        });
      },
      preConfirm: () => {
        const participantId = document.querySelector<HTMLSelectElement>(
          "#roster-participant",
        )?.value;
        const spaceId =
          document.querySelector<HTMLSelectElement>("#roster-space")?.value;
        const functionId =
          document.querySelector<HTMLSelectElement>("#roster-function")?.value;
        if (!participantId || !spaceId || !functionId) {
          Swal.showValidationMessage(
            "Selecione o participante, o ambiente e uma função compatível.",
          );
          return false;
        }
        return {
          userId: participantId,
          spaceId,
          functionId,
        };
      },
    });
    if (!result.isConfirmed || !result.value) return;
    this.http
      .post<any>(
        `${this.api}/events/${this.selected.id}/participants`,
        {
          ...result.value,
          functionId: result.value.functionId || undefined,
        },
        { headers: this.headers() },
      )
      .subscribe({
        next: (response) => {
          const row = { ...response.participation, user: response.user };
          this.selected.participations = [
            ...(this.selected.participations || []).filter(
              (entry: any) => entry.userId !== response.user.id,
            ),
            row,
          ];
          this.refreshSelectedEvent();
          this.successAlert(
            "Participante alocado",
            `${response.user.name} foi alocado neste evento.`,
          );
        },
        error: (e) => {
          if (e.status === 409)
            void Swal.fire({
              icon: "warning",
              title: "Conflito de horário",
              text:
                e.error?.message ||
                "Este participante já está alocado em outro evento no mesmo horário.",
              confirmButtonText: "Entendi",
            });
          else
            this.showError(e, "Não foi possível alocar o participante no evento.");
        },
      });
  }
  async addVenue() {
    const values = await this.formPopup("Cadastrar unidade", [
      { name: "name", label: "Nome da unidade", required: true, uppercase: true },
      { name: "address", label: "Endereço" },
      { name: "notes", label: "Observações" },
    ]);
    if (!values) return;
    this.http
      .post<any>(
        `${this.api}/events/${this.selected.id}/venues`,
        {
          name: values.name,
          address: values.address || undefined,
          notes: values.notes || undefined,
        },
        { headers: this.headers() },
      )
      .subscribe({
        next: (r) => {
          this.selected.venues = [
            ...(this.selected.venues || []),
            { ...r, buildings: [], floors: [] },
          ];
          this.refreshSelectedEvent();
          this.successAlert(
            "Unidade cadastrada",
            `${r.name} foi adicionada ao evento.`,
          );
        },
        error: (e) =>
          this.showError(e, "Não foi possível cadastrar a unidade."),
      });
  }
  editVenue(venue: any) {
    this.editingVenueId = venue.id;
    this.editingVenueName = venue.name;
    this.editingVenueAddress = venue.address || "";
    this.editingVenueNotes = venue.notes || "";
  }
  cancelEditVenue() {
    this.editingVenueId = null;
    this.editingVenueName = "";
    this.editingVenueAddress = "";
    this.editingVenueNotes = "";
  }
  saveVenue(venue: any) {
    this.http
      .put<any>(
        `${this.api}/events/${this.selected.id}/venues/${venue.id}`,
        {
          name: this.editingVenueName.trim(),
          address: this.editingVenueAddress.trim() || undefined,
          notes: this.editingVenueNotes.trim() || undefined,
        },
        { headers: this.headers() },
      )
      .subscribe({
        next: (r) => {
          Object.assign(venue, r);
          this.cancelEditVenue();
          this.refreshSelectedEvent();
          this.successAlert(
            "Unidade / prédio atualizada",
            `${r.name} foi salva.`,
          );
        },
        error: (e) => this.showError(e, "Não foi possível atualizar o local."),
      });
  }
  async deleteVenue(venue: any) {
    const confirmation = await Swal.fire({
      icon: "warning",
      title: "Excluir unidade / prédio?",
      text: `${venue.name}, seus andares, setores e ambientes serão removidos. Alocações desses espaços também serão apagadas.`,
      showCancelButton: true,
      confirmButtonText: "Excluir unidade / prédio",
      cancelButtonText: "Cancelar",
      customClass: { confirmButton: "confirm-danger" },
    });
    if (!confirmation.isConfirmed) return;
    this.http
      .delete(`${this.api}/events/${this.selected.id}/venues/${venue.id}`, {
        headers: this.headers(),
      })
      .subscribe({
        next: () => {
          this.selected.venues = this.selected.venues.filter(
            (v: any) => v.id !== venue.id,
          );
          this.refreshSelectedEvent();
          this.successAlert(
            "Unidade / prédio excluída",
            `${venue.name} foi removida.`,
          );
        },
        error: (e) => this.showError(e, "Não foi possível excluir o local."),
      });
  }
  async addBuilding(venue: any) {
    const eventId = this.selected.id;
    const values = await this.multiFormPopup(`Adicionar prédios em ${venue.name}`, [
      {
        name: "name",
        label: "Nome do prédio",
        placeholder: "Ex.: Prédio A",
        required: true,
        uppercase: true,
        unique: true,
        existingValues: (venue.buildings || []).map((building: any) => building.name),
      },
    ]);
    if (!values) return;
    const created = await this.createRowsSequentially(
      values,
      "prédios",
      (row) =>
        this.http.post<any>(
          `${this.api}/events/${eventId}/venues/${venue.id}/buildings`,
          { name: row.name },
          { headers: this.headers() },
        ),
      (building) => {
        venue.buildings = [
          ...(venue.buildings || []),
          { ...building, floors: [] },
        ];
      },
    );
    if (!created) return;
    this.successAlert(
      "Prédios cadastrados",
      `${created.length} ${created.length === 1 ? "prédio foi adicionado" : "prédios foram adicionados"} a ${venue.name}.`,
    );
  }
  editBuilding(building: any) {
    this.editingBuildingId = building.id;
    this.editingBuildingName = building.name;
  }
  cancelEditBuilding() {
    this.editingBuildingId = null;
    this.editingBuildingName = "";
  }
  saveBuilding(venue: any, building: any) {
    this.http
      .put<any>(
        `${this.api}/events/${this.selected.id}/venues/${venue.id}/buildings/${building.id}`,
        { name: this.editingBuildingName.trim() },
        { headers: this.headers() },
      )
      .subscribe({
        next: (r) => {
          Object.assign(building, r);
          this.cancelEditBuilding();
          this.refreshSelectedEvent();
          this.successAlert("Prédio atualizado", `${r.name} foi salvo.`);
        },
        error: (e) => this.showError(e, "Não foi possível atualizar o prédio."),
      });
  }
  async deleteBuilding(venue: any, building: any) {
    const confirmation = await Swal.fire({
      icon: "warning",
      title: "Excluir prédio?",
      text: `${building.name}, seus andares, setores e ambientes serão removidos, junto com as alocações correspondentes.`,
      showCancelButton: true,
      confirmButtonText: "Excluir prédio",
      cancelButtonText: "Cancelar",
      customClass: { confirmButton: "confirm-danger" },
    });
    if (!confirmation.isConfirmed) return;
    this.http
      .delete(
        `${this.api}/events/${this.selected.id}/venues/${venue.id}/buildings/${building.id}`,
        { headers: this.headers() },
      )
      .subscribe({
        next: () => {
          venue.buildings = venue.buildings.filter(
            (item: any) => item.id !== building.id,
          );
          this.refreshSelectedEvent();
          this.successAlert(
            "Prédio excluído",
            `${building.name} foi removido.`,
          );
        },
        error: (e) => this.showError(e, "Não foi possível excluir o prédio."),
      });
  }
  async addFloor(building: any) {
    const eventId = this.selected.id;
    const values = await this.multiFormPopup(
      `Adicionar andares / pavimentos em ${building.name}`,
      [
        {
          name: "name",
          label: "Nome do andar / pavimento",
          placeholder: "Ex.: 1º andar",
          required: true,
          uppercase: true,
          unique: true,
          existingValues: (building.floors || []).map((floor: any) => floor.name),
        },
        {
          name: "code",
          label: "Código do pavimento",
          placeholder: "Ex.: A01",
          unique: true,
          existingValues: (building.floors || []).map((floor: any) => floor.code),
        },
      ],
    );
    if (!values) return;
    const created = await this.createRowsSequentially(
      values,
      "andares / pavimentos",
      (row) =>
        this.http.post<any>(
          `${this.api}/events/${eventId}/buildings/${building.id}/floors`,
          { name: row.name, code: row.code || undefined },
          { headers: this.headers() },
        ),
      (floor) => {
        building.floors = [
          ...(building.floors || []),
          { ...floor, spaces: [] },
        ];
      },
    );
    if (!created) return;
    this.successAlert(
      "Andares / pavimentos cadastrados",
      `${created.length} ${created.length === 1 ? "andar foi adicionado" : "andares foram adicionados"} a ${building.name}.`,
    );
  }
  editFloor(floor: any) {
    this.editingFloorId = floor.id;
    this.editingFloorName = floor.name;
    this.editingFloorCode = floor.code || "";
  }
  cancelEditFloor() {
    this.editingFloorId = null;
    this.editingFloorName = "";
    this.editingFloorCode = "";
  }
  saveFloor(building: any, floor: any) {
    this.http
      .put<any>(
        `${this.api}/events/${this.selected.id}/buildings/${building.id}/floors/${floor.id}`,
        {
          name: this.editingFloorName.trim(),
          code: this.editingFloorCode.trim() || undefined,
        },
        { headers: this.headers() },
      )
      .subscribe({
        next: (r) => {
          Object.assign(floor, r);
          this.cancelEditFloor();
          this.refreshSelectedEvent();
          this.successAlert("Andar atualizado", `${r.name} foi salvo.`);
        },
        error: (e) => this.showError(e, "Não foi possível atualizar o andar."),
      });
  }
  async deleteFloor(building: any, floor: any) {
    const confirmation = await Swal.fire({
      icon: "warning",
      title: "Excluir andar / pavimento?",
      text: `${floor.name}, seus setores e ambientes serão removidos. Alocações desses espaços também serão apagadas.`,
      showCancelButton: true,
      confirmButtonText: "Excluir andar / pavimento",
      cancelButtonText: "Cancelar",
      customClass: { confirmButton: "confirm-danger" },
    });
    if (!confirmation.isConfirmed) return;
    this.http
      .delete(
        `${this.api}/events/${this.selected.id}/buildings/${building.id}/floors/${floor.id}`,
        { headers: this.headers() },
      )
      .subscribe({
        next: () => {
          building.floors = building.floors.filter(
            (f: any) => f.id !== floor.id,
          );
          this.refreshSelectedEvent();
          this.successAlert(
            "Andar / pavimento excluído",
            `${floor.name} foi removido.`,
          );
        },
        error: (e) => this.showError(e, "Não foi possível excluir o andar."),
      });
  }
  async addSpace(floor: any) {
    const eventId = this.selected.id;
    const values = await this.multiFormPopup(`Adicionar ambientes em ${floor.name}`, [
      {
        name: "name",
        label: "Nome do ambiente",
        placeholder: "Ex.: Sala 101",
        required: true,
        uppercase: true,
        unique: true,
        existingValues: this.floorSpaces(floor).map((space: any) => space.name),
      },
      {
        name: "type",
        label: "Tipo de ambiente",
        type: "select",
        required: true,
        options: [
          { value: "SALA", label: "Sala" },
          { value: "CORREDOR", label: "Corredor" },
          { value: "BANHEIRO", label: "Banheiro" },
          { value: "SALA_COORDENACAO", label: "Sala de coordenação" },
        ],
      },
      {
        name: "studentCapacity",
        label: "Capacidade de alunos",
        type: "number",
        min: 0,
        step: 1,
        value: 0,
        integer: true,
        visibleWhen: { field: "type", value: "SALA" },
      },
      {
        name: "hasAdditionalTime",
        label: "Tempo adicional",
        type: "toggle",
        value: "false",
        visibleWhen: { field: "type", value: "SALA" },
      },
      {
        name: "requiredStaff",
        label: "Equipe necessária",
        type: "number",
        min: 0,
        step: 1,
        integer: true,
        hiddenWhen: { field: "type", value: "SALA_COORDENACAO" },
      },
      {
        name: "participationId",
        label: "Membro da equipe para alocar agora (opcional)",
        type: "select",
        placeholder: "Não alocar agora",
        options: (this.selected.participations || [])
          .filter((p: any) => !(p.assignments || []).length && !this.isAssistant(p))
          .map((p: any) => ({
            value: p.id,
            label: p.user?.name || "Membro da equipe",
          })),
        unique: true,
        hiddenWhen: { field: "type", value: "SALA_COORDENACAO" },
      },
    ]);
    if (!values) return;
    const created = await this.createRowsSequentially(
      values,
      "ambientes",
      (row) =>
        this.http.post<any>(
          `${this.api}/events/${eventId}/floors/${floor.id}/spaces`,
          {
            name: row.name,
            type: row.type,
            requiredStaff:
              row.type === "SALA_COORDENACAO" || row.requiredStaff === ""
                ? 0
                : Number(row.requiredStaff),
            studentCapacity:
              row.type === "SALA" ? Number(row.studentCapacity || 0) : 0,
            hasAdditionalTime:
              row.type === "SALA" && row.hasAdditionalTime === "true",
            participationId:
              row.type === "SALA_COORDENACAO"
                ? undefined
                : row.participationId || undefined,
          },
          { headers: this.headers() },
        ),
      (space, row) => {
        floor.spaces = [...(floor.spaces || []), space];
        if (
          this.selected?.id !== eventId ||
          row.type === "SALA_COORDENACAO" ||
          !row.participationId
        )
          return;
        const assignment = space.assignments?.find(
          (item: any) => item.participationId === row.participationId,
        );
        const participant = this.selected.participations?.find(
          (item: any) => item.id === row.participationId,
        );
        if (assignment && participant)
          participant.assignments = [
            ...(participant.assignments || []),
            assignment,
          ];
      },
    );
    if (!created) return;
    const assignmentsCreated = values.some(
      (row) => row.type !== "SALA_COORDENACAO" && row.participationId,
    );
    this.successAlert(
      "Ambientes cadastrados",
      `${created.length} ${created.length === 1 ? "ambiente foi adicionado" : "ambientes foram adicionados"} a ${floor.name}.${assignmentsCreated ? " As alocações selecionadas também foram criadas." : ""}`,
    );
  }
  async selectCoordinatorRoom() {
    const rooms = this.coordinatorRoomSpaces;
    if (!rooms.length) {
      this.showError(
        null,
        "Cadastre uma sala de coordenação antes de definir o local do coordenador.",
      );
      return;
    }
    const eventId = this.selected.id;
    const values = await this.formPopup(
      "Definir sala do coordenador",
      [
        {
          name: "spaceId",
          label: "Sala de coordenação",
          type: "select",
          required: true,
          value: this.selected.coordinatorSpaceId || "",
          options: rooms.map((space: any) => ({
            value: space.id,
            label: `${space.venue} · ${space.building} · ${space.floor} · ${space.name}`,
          })),
        },
      ],
    );
    if (!values) return;
    this.http
      .put<any>(
        `${this.api}/events/${eventId}/coordinator-space`,
        { spaceId: values.spaceId },
        { headers: this.headers() },
      )
      .subscribe({
        next: (result) => {
          if (this.selected?.id === eventId) {
            this.selected.coordinatorSpaceId = result.coordinatorSpaceId;
            this.refreshSelectedEvent();
          } else this.load();
          this.successAlert(
            "Sala de coordenação definida",
            "A sala de coordenação foi definida para o responsável pelo evento.",
          );
        },
        error: (e) =>
          this.showError(e, "Não foi possível definir a sala do coordenador."),
      });
  }
  async registerFloorRoomStudentCounts(floor: any) {
    const rooms = this.floorRoomSpaces(floor);
    if (!rooms.length) return;
    const countFields = [
      { key: "studentsPresent", label: "Presentes" },
      { key: "studentsAbsent", label: "Ausentes" },
      { key: "studentsIncluded", label: "Incluídos" },
      { key: "studentsTransferred", label: "Transferidos" },
    ] as const;
    const inputId = (spaceId: string, field: string) =>
      `floor-room-${spaceId}-${field}`;
    const rows = rooms
      .map(
        (space: any) => `<tr>
          <th scope="row">${this.escapePopupHtml(space.name)}</th>
          <td class="number">${Number(space.studentCapacity || 0) || "—"}</td>
          ${countFields
            .map(
              ({ key }) => `<td>
                <input
                  id="${this.escapePopupHtml(inputId(space.id, key))}"
                  class="room-count-input"
                  type="number"
                  min="0"
                  step="1"
                  value="${Number(space[key] || 0)}"
                  aria-label="${this.escapePopupHtml(`${space.name} - ${countFields.find((field) => field.key === key)?.label}`)}"
                >
              </td>`,
            )
            .join("")}
        </tr>`,
      )
      .join("");
    const result = await Swal.fire<any>({
      title: `Registrar Quantitativo - ${this.escapePopupHtml(floor.name)}`,
      html: `<p class="room-count-hint">Informe os quantitativos de cada sala. Total considerado: presentes + ausentes + incluídos − transferidos.</p>
        <div class="room-count-table-wrap">
          <table class="room-count-table">
            <thead>
              <tr>
                <th scope="col">Sala</th>
                <th scope="col">Capacidade</th>
                <th scope="col">Presentes</th>
                <th scope="col">Ausentes</th>
                <th scope="col">Incluídos</th>
                <th scope="col">Transferidos</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>`,
      customClass: {
        popup: "swal-form-popup floor-room-count-popup",
        confirmButton: "save-action",
        cancelButton: "cancel-action",
      },
      showCancelButton: true,
      confirmButtonText: "Salvar quantitativos",
      cancelButtonText: "Cancelar",
      focusConfirm: false,
      didOpen: () =>
        document
          .querySelector<HTMLInputElement>(
            ".floor-room-count-popup .room-count-input",
          )
          ?.focus(),
      preConfirm: () => {
        const entries: any[] = [];
        for (const space of rooms) {
          const counts: Record<string, number> = {};
          for (const field of countFields) {
            const input = document.getElementById(
              inputId(space.id, field.key),
            ) as HTMLInputElement | null;
            const value = Number(input?.value.trim() || 0);
            if (
              !Number.isSafeInteger(value) ||
              value < 0 ||
              value > 2147483647
            ) {
              Swal.showValidationMessage(
                `${field.label} em ${this.escapePopupHtml(space.name)} deve ser um inteiro igual ou maior que zero.`,
              );
              return false;
            }
            counts[field.key] = value;
          }
          if (
            counts["studentsPresent"] +
              counts["studentsAbsent"] +
              counts["studentsIncluded"] -
              counts["studentsTransferred"] <
            0
          ) {
            Swal.showValidationMessage(
              `Em ${this.escapePopupHtml(space.name)}, transferidos não pode superar o total de alunos.`,
            );
            return false;
          }
          entries.push({ spaceId: space.id, ...counts });
        }
        return entries;
      },
    });
    if (!result.isConfirmed || !Array.isArray(result.value)) return;
    this.http
      .put<any[]>(
        `${this.api}/events/${this.selected.id}/floors/${floor.id}/student-counts`,
        { rooms: result.value },
        { headers: this.headers() },
      )
      .subscribe({
        next: (updatedRooms) => {
          const roomById = new Map(
            updatedRooms.map((space) => [space.id, space]),
          );
          for (const space of rooms) {
            const updated = roomById.get(space.id);
            if (updated) Object.assign(space, updated);
          }
          this.refreshSelectedEvent();
          this.successAlert(
            "Quantitativos registrados",
            `Os dados das ${rooms.length} salas do andar ${floor.name} foram atualizados.`,
          );
        },
        error: (error) =>
          this.showError(
            error,
            "Não foi possível registrar os quantitativos das salas.",
          ),
      });
  }
  editSpace(space: any) {
    this.editingSpaceId = space.id;
    this.editingSpaceName = space.name;
    this.editingSpaceType = space.type;
    this.editingSpaceStaff = space.requiredStaff;
    this.editingSpaceCapacity = space.studentCapacity || 0;
    this.editingSpaceHasAdditionalTime = space.hasAdditionalTime === true;
    this.editingSpaceParticipantId = "";
  }
  cancelEditSpace() {
    this.editingSpaceId = null;
    this.editingSpaceName = "";
    this.editingSpaceStaff = 0;
    this.editingSpaceCapacity = 0;
    this.editingSpaceHasAdditionalTime = false;
    this.editingSpaceParticipantId = "";
  }
  saveSpace(floor: any, space: any) {
    const isCoordinatorSpace =
      this.editingSpaceType === "SALA_COORDENACAO";
    const payload = {
      name: this.editingSpaceName.trim(),
      type: this.editingSpaceType,
      requiredStaff: isCoordinatorSpace ? 0 : Number(this.editingSpaceStaff),
      studentCapacity: Number(this.editingSpaceCapacity),
      hasAdditionalTime:
        this.editingSpaceType === "SALA" &&
        this.editingSpaceHasAdditionalTime,
      participationId: isCoordinatorSpace
        ? undefined
        : this.editingSpaceParticipantId || undefined,
    };
    this.http
      .put<any>(
        `${this.api}/events/${this.selected.id}/floors/${floor.id}/spaces/${space.id}`,
        payload,
        { headers: this.headers() },
      )
      .subscribe({
        next: (r) => {
          Object.assign(space, r);
          this.cancelEditSpace();
          this.refreshSelectedEvent();
          this.successAlert(
            "Espaço atualizado",
            isCoordinatorSpace
              ? `${r.name} foi salvo sem equipe necessária ou participante alocado.`
              : `${r.name} foi salvo.`,
          );
        },
        error: (e) => this.showError(e, "Não foi possível atualizar o espaço."),
      });
  }
  async deleteSpace(floor: any, space: any) {
    const confirmation = await Swal.fire({
      icon: "warning",
      title: "Excluir ambiente?",
      text: `${space.name} será removido e as alocações deste espaço serão apagadas.`,
      showCancelButton: true,
      confirmButtonText: "Excluir ambiente",
      cancelButtonText: "Cancelar",
      customClass: { confirmButton: "confirm-danger" },
    });
    if (!confirmation.isConfirmed) return;
    this.http
      .delete(
        `${this.api}/events/${this.selected.id}/floors/${floor.id}/spaces/${space.id}`,
        { headers: this.headers() },
      )
      .subscribe({
        next: () => {
          floor.spaces = floor.spaces.filter((s: any) => s.id !== space.id);
          this.refreshSelectedEvent();
          this.successAlert("Ambiente excluído", `${space.name} foi removido.`);
        },
        error: (e) => this.showError(e, "Não foi possível excluir o ambiente."),
      });
  }
  loadNotifications(event: any = this.selected) {
    if (!event?.id) return;
    this.http
      .get<
        any[]
      >(`${this.api}/events/${event.id}/notifications`, { headers: this.headers() })
      .subscribe({
        next: (rows) => {
          for (const p of event.participations || []) {
            p.credentialsDeliveryFailed = rows.some(
              (n: any) =>
                n.userId === p.userId &&
                n.type === "CREDENTIALS" &&
                n.status === "FAILED",
            );
            p.paymentNotificationFailed = rows.some(
              (n: any) =>
                p.paymentDone &&
                n.userId === p.userId &&
                n.type === "PAYMENT" &&
                n.status === "FAILED",
            );
          }
        },
        error: () => {},
      });
  }
  retryCredentials(p: any) {
    this.http
      .post<any>(
        `${this.api}/events/${this.selected.id}/participants/${p.userId}/credentials/retry`,
        {},
        { headers: this.headers() },
      )
      .subscribe({
        next: (r) => {
          if (r.sent) {
            p.credentialsDeliveryFailed = false;
            this.successAlert(
              "Senha provisória enviada",
              "A nova senha provisória foi enviada ao e-mail cadastrado. No próximo acesso, o membro da equipe deverá criar uma nova senha pessoal.",
            );
          } else this.showError(null, r.message || "Falha no envio.");
        },
        error: (e) =>
          this.showError(e, "Não foi possível reenviar as credenciais."),
      });
  }
  loadMailbags() {
    if (!this.selected) return;
    this.http
      .get<
        any[]
      >(`${this.api}/events/${this.selected.id}/mailbags`, { headers: this.headers() })
      .subscribe({
        next: (bags) => {
          this.selected.mailbags = bags.map((b) => {
            const open = b.checks.find((c: any) => c.stage === "ABERTURA");
            return {
              ...b,
              closeDraft: {
                sealId: open?.sealId || "",
                sealStatus: open?.sealStatus || "INTEGRO",
                observation: "",
                occurrence: "",
                photoData: "",
                visualConfirmed: false,
              },
            };
          });
        },
        error: (e) =>
          this.showError(e, "Não foi possível carregar os malotes."),
      });
  }
  hasClosingCheck(bag: any) {
    return (bag.checks || []).some((c: any) => c.stage === "FECHAMENTO");
  }
  getMailbagCheck(bag: any, stage: string) {
    return (bag.checks || []).find((check: any) => check.stage === stage);
  }
  startEventOperation() {
    this.http
      .post<any>(
        `${this.api}/events/${this.selected.id}/open`,
        {},
        { headers: this.headers() },
      )
      .subscribe({
        next: (r) => {
          Object.assign(this.selected, r);
          this.refreshSelectedEvent();
          this.successAlert("Evento iniciado", "A operação foi aberta.");
        },
        error: (e) => this.showError(e, "Não foi possível iniciar o evento."),
      });
  }
  readBagPhoto(event: any, target: any) {
    const file = event?.target?.files?.[0];
    if (!file) return;
    if (file.size > 7 * 1024 * 1024) {
      this.showError(null, "A foto deve ter no máximo 7 MB.");
      event.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => (target.photoData = String(reader.result || ""));
    reader.onerror = () => this.showError(null, "Não foi possível ler a foto.");
    reader.readAsDataURL(file);
  }
  editMailbagCheck(check: any) {
    this.editingMailbagCheckId = check.id;
    this.mailbagCheckDraft = {
      sealId: check.sealId || "",
      sealStatus: check.sealStatus || "INTEGRO",
      observation: check.observation || "",
      occurrence: check.occurrence || "",
      photoData: check.photoData || "",
      visualConfirmed: !!check.visualConfirmed,
    };
  }
  cancelEditMailbagCheck() {
    this.editingMailbagCheckId = null;
    this.mailbagCheckDraft = {};
  }
  viewMailbagCheck(bag: any, check: any) {
    const stage =
      check.stage === "ABERTURA"
        ? "Recebimento das provas"
        : "Envio do malote ao correio";
    const values = [
      `<p><strong>Malote:</strong> ${this.escapePopupHtml(bag.labelId)}</p>`,
      `<p><strong>Lacre:</strong> ${this.escapePopupHtml(check.sealId)}</p>`,
      `<p><strong>Estado:</strong> ${this.escapePopupHtml(check.sealStatus)}</p>`,
      check.observation
        ? `<p><strong>Observação:</strong> ${this.escapePopupHtml(check.observation)}</p>`
        : "",
      check.occurrence
        ? `<p><strong>Ocorrência:</strong> ${this.escapePopupHtml(check.occurrence)}</p>`
        : "",
      `<p><strong>Conferência visual:</strong> ${check.visualConfirmed ? "Confirmada" : "Não confirmada"}</p>`,
      `<p><strong>Registrado em:</strong> ${this.escapePopupHtml(this.formatBrazilianDateTime(check.createdAt))}</p>`,
      check.updatedAt
        ? `<p><strong>Atualizado em:</strong> ${this.escapePopupHtml(this.formatBrazilianDateTime(check.updatedAt))}</p>`
        : "",
    ].join("");
    Swal.fire({
      title: `${stage} do malote`,
      html: values,
      imageUrl: check.photoData || undefined,
      imageAlt: `Foto do processo: ${stage.toLowerCase()}`,
      imageWidth: 640,
      confirmButtonText: "Fechar",
    });
  }
  saveMailbagCheck(bag: any, check: any) {
    this.http
      .put<any>(
        `${this.api}/events/${this.selected.id}/mailbags/${bag.id}/checks/${check.id}`,
        this.mailbagCheckDraft,
        { headers: this.headers() },
      )
      .subscribe({
        next: () => {
          this.cancelEditMailbagCheck();
          this.refreshSelectedEvent();
          this.successAlert(
            "Conferência atualizada",
            "Os dados e a visualização do malote foram atualizados.",
          );
        },
        error: (e) =>
          this.showError(e, "Não foi possível editar a conferência do malote."),
      });
  }
  async openMailbagReceiptPopup() {
    if (this.savingMailbag) return;
    const result = await Swal.fire({
      title: "Recebimento do malote de provas",
      html: `
        <div class="swal-mailbag-form">
          <label for="receipt-label">Etiqueta do malote</label>
          <input id="receipt-label" class="swal2-input" placeholder="Ex.: PROVAS-001">
          <label for="receipt-seal">Número do lacre</label>
          <input id="receipt-seal" class="swal2-input" placeholder="Número do lacre">
          <label for="receipt-status">Estado do lacre</label>
          <select id="receipt-status" class="swal2-select">
            <option value="INTEGRO">Íntegro</option>
            <option value="VIOLADO">Violado</option>
            <option value="AUSENTE">Ausente</option>
          </select>
          <label for="receipt-observation">Observações</label>
          <input id="receipt-observation" class="swal2-input" placeholder="Opcional">
          <label for="receipt-photo">Foto da etiqueta e do lacre</label>
          <input id="receipt-photo" class="swal2-file" type="file" accept="image/*">
          <label class="swal-mailbag-confirm" for="receipt-visual">
            <input id="receipt-visual" type="checkbox">
            Confirmei visualmente a etiqueta e o lacre
          </label>
        </div>`,
      customClass: { popup: "swal-form-popup" },
      showCancelButton: true,
      confirmButtonText: "Registrar recebimento",
      cancelButtonText: "Cancelar",
      focusConfirm: false,
      preConfirm: async () => {
        const popup = Swal.getPopup();
        const value = (selector: string) =>
          popup?.querySelector<HTMLInputElement | HTMLSelectElement>(selector)?.value.trim() || "";
        const labelId = value("#receipt-label");
        const sealId = value("#receipt-seal");
        const sealStatus = value("#receipt-status");
        const observation = value("#receipt-observation");
        const photo = popup?.querySelector<HTMLInputElement>("#receipt-photo")?.files?.[0];
        const visualConfirmed = !!popup?.querySelector<HTMLInputElement>("#receipt-visual")?.checked;
        if (!labelId || !sealId) {
          Swal.showValidationMessage("Informe a etiqueta do malote e o número do lacre.");
          return false;
        }
        if (!photo) {
          Swal.showValidationMessage("Anexe uma foto da etiqueta e do lacre.");
          return false;
        }
        if (!photo.type.startsWith("image/")) {
          Swal.showValidationMessage("Selecione um arquivo de imagem válido.");
          return false;
        }
        if (photo.size > 7 * 1024 * 1024) {
          Swal.showValidationMessage("A foto deve ter no máximo 7 MB.");
          return false;
        }
        if (!visualConfirmed) {
          Swal.showValidationMessage("Confirme visualmente a etiqueta e o lacre.");
          return false;
        }
        try {
          const photoData = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ""));
            reader.onerror = () => reject(new Error("Não foi possível ler a foto."));
            reader.readAsDataURL(photo);
          });
          return { labelId, sealId, sealStatus, observation, photoData, visualConfirmed };
        } catch {
          Swal.showValidationMessage("Não foi possível ler a foto selecionada. Tente novamente.");
          return false;
        }
      },
    });
    if (result.isConfirmed && result.value) this.registerOpeningBag(result.value);
  }
  registerOpeningBag(draft: any) {
    if (this.savingMailbag) return;
    this.savingMailbag = true;
    void Swal.fire({
      title: "Registrando recebimento",
      text: "Aguarde enquanto salvamos a conferência do malote.",
      allowOutsideClick: false,
      allowEscapeKey: false,
      didOpen: () => Swal.showLoading(),
    });
    this.http
      .post<any>(
        `${this.api}/events/${this.selected.id}/mailbags`,
        draft,
        { headers: this.headers() },
      )
      .subscribe({
        next: () => {
          this.savingMailbag = false;
          Swal.close();
          this.refreshSelectedEvent();
          this.successAlert(
            "Malote registrado",
            "O recebimento das provas foi registrado.",
          );
        },
        error: (e) => {
          this.savingMailbag = false;
          Swal.close();
          this.showError(e, "Não foi possível registrar o recebimento do malote.");
        },
      });
  }
  saveClosingCheck(bag: any) {
    this.http
      .post(
        `${this.api}/events/${this.selected.id}/mailbags/${bag.id}/close-check`,
        bag.closeDraft,
        { headers: this.headers() },
      )
      .subscribe({
        next: () => {
          this.refreshSelectedEvent();
          this.successAlert(
            "Envio ao correio registrado",
            "A conferência do malote para envio foi salva.",
          );
        },
        error: (e) =>
          this.showError(e, "Não foi possível registrar o envio ao correio."),
      });
  }
  finishEventOperation() {
    this.http
      .post<any>(
        `${this.api}/events/${this.selected.id}/close`,
        {},
        { headers: this.headers() },
      )
      .subscribe({
        next: (r) => {
          Object.assign(this.selected, r);
          this.refreshSelectedEvent();
          this.successAlert(
            "Evento encerrado",
            "Todos os malotes foram conferidos ou tiveram ocorrência registrada.",
          );
        },
        error: (e) => this.showError(e, "Não foi possível encerrar o evento."),
      });
  }
  async reopenEventOperation() {
    const confirmation = await Swal.fire({
      icon: "warning",
      title: "Reabrir operação?",
      text: "O evento voltará para Não iniciado. Os malotes e as conferências serão preservados.",
      showCancelButton: true,
      confirmButtonText: "Reabrir operação",
      cancelButtonText: "Cancelar",
    });
    if (!confirmation.isConfirmed) return;
    this.http
      .post<any>(
        `${this.api}/events/${this.selected.id}/reopen`,
        {},
        { headers: this.headers() },
      )
      .subscribe({
        next: (event) => {
          Object.assign(this.selected, event);
          this.refreshSelectedEvent();
          this.successAlert(
            "Operação reaberta",
            "O status voltou para Não iniciado e o histórico foi preservado.",
          );
        },
        error: (e) => this.showError(e, "Não foi possível reabrir a operação."),
      });
  }
  retryPaymentNotification(event: any, p: any) {
    if (!p?.paymentDone) {
      this.showError(
        null,
        "Só é possível reenviar o aviso após confirmar o pagamento.",
      );
      return;
    }
    this.http
      .post<any>(
        `${this.api}/events/${event.id}/participants/${p.userId}/payment-notification/retry`,
        {},
        { headers: this.headers() },
      )
      .subscribe({
        next: (r) => {
          if (r.sent) {
            p.paymentNotificationFailed = false;
            this.successAlert(
              "E-mail enviado",
              "A confirmação de pagamento foi reenviada.",
            );
          } else
            this.showError(
              null,
              r.message || "Não foi possível enviar o e-mail.",
            );
        },
        error: (e) => this.showError(e, "Não foi possível reenviar o e-mail."),
      });
  }
  addFunction() {
    if (!this.selected) return;
    this.http
      .get<any[]>(
        `${this.api}/events/${this.selected.id}/function-catalog`,
        { headers: this.headers() },
      )
      .subscribe({
        next: (catalog) => {
          const available = catalog.filter(
            (jobFunction) =>
            !(this.selected?.functions || []).some(
                (eventFunction: any) =>
                  eventFunction.coordinatorFunctionId === jobFunction.id,
              ),
          );
          if (!available.length) {
            void Swal.fire({
              icon: "info",
              title: "Nenhuma função disponível",
              text: "Cadastre outra função no catálogo geral ou verifique as funções deste evento.",
              confirmButtonText: "OK",
            });
            return;
          }
          void this.promptAddEventFunction(available);
        },
        error: (e) =>
          this.showError(e, "Não foi possível carregar o catálogo de funções."),
      });
  }
  private async promptAddEventFunction(catalog: any[]) {
    const inputOptions = Object.fromEntries(
      catalog.map((jobFunction) => [
        jobFunction.id,
        `${jobFunction.name} — ${this.spaceTypeLabel(jobFunction.spaceType)}`,
      ]),
    );
    const result = await Swal.fire({
      title: "Adicionar função ao evento",
      input: "select",
      inputOptions,
      inputPlaceholder: "Selecione uma função do catálogo",
      html: '<div class="swal-form-fields"><label class="swal-form-label" for="event-function-pay">Valor base no evento (R$)</label><input id="event-function-pay" class="swal2-input" type="number" min="0" step="0.01" placeholder="Opcional"></div>',
      customClass: { popup: "swal-form-popup" },
      focusConfirm: false,
      showCancelButton: true,
      confirmButtonText: "Adicionar",
      cancelButtonText: "Cancelar",
      inputValidator: (value) =>
        value ? undefined : "Selecione uma função do catálogo.",
      preConfirm: (coordinatorFunctionId) => {
        const rawPay = String(
          (document.getElementById("event-function-pay") as HTMLInputElement)
            ?.value || "",
        ).trim();
        if (
          rawPay !== "" &&
          (!Number.isFinite(Number(rawPay)) || Number(rawPay) < 0)
        ) {
          Swal.showValidationMessage("O valor deve ser zero ou maior.");
          return false;
        }
        return {
          coordinatorFunctionId: String(coordinatorFunctionId),
          payAmount: rawPay === "" ? undefined : Number(rawPay),
        };
      },
    });
    if (!result.isConfirmed || !result.value || !this.selected) return;
    this.http
      .post<any>(
        `${this.api}/events/${this.selected.id}/functions`,
        result.value,
        { headers: this.headers() },
      )
      .subscribe({
        next: (fn) => {
          this.selected.functions = [...(this.selected.functions || []), fn];
          this.refreshSelectedEvent();
          this.successAlert(
            "Função adicionada ao evento",
            `${fn.name} e seu valor base foram configurados para este evento.`,
          );
        },
        error: (e) =>
          this.showError(e, "Não foi possível adicionar a função ao evento."),
      });
  }
  editFunction(fn: any) {
    this.editingFunctionId = fn.id;
    this.editingFunctionPay =
      fn.payAmount === null || fn.payAmount === undefined
        ? null
        : Number(fn.payAmount);
  }
  cancelEditFunction() {
    this.editingFunctionId = null;
    this.editingFunctionPay = null;
  }
  private showSavedFunction(updatedFunction: any) {
    if (this.selected) {
      this.selected.functions = (this.selected.functions || []).map(
        (current: any) =>
          current.id === updatedFunction.id ? { ...updatedFunction } : current,
      );
    }
    this.cancelEditFunction();
    this.changeDetector.detectChanges();
    this.load();
  }
  saveFunction(fn: any) {
    const payAmount =
      this.editingFunctionPay === null || this.editingFunctionPay === undefined
        ? null
        : Number(this.editingFunctionPay);
    if (payAmount !== null && (!Number.isFinite(payAmount) || payAmount < 0)) {
      this.showError(null, "O valor do pagamento deve ser zero ou maior.");
      return;
    }
    this.http
      .put<any>(
        `${this.api}/events/${this.selected.id}/functions/${fn.id}`,
        { payAmount },
        { headers: this.headers() },
      )
      .subscribe({
        next: (r) => {
          this.showSavedFunction(r);
          this.successAlert(
            "Valor atualizado",
            `O valor base de ${r.name} neste evento foi salvo.`,
          );
        },
        error: (e) => this.showError(e, "Não foi possível atualizar a função."),
      });
  }
  async deleteEventFunction(fn: any) {
    const eventId = this.selected?.id;
    if (!eventId) return;
    const confirmation = await Swal.fire({
      icon: "warning",
      title: "Excluir função deste evento?",
      text: `${fn.name} será removida somente deste evento. As alocações vinculadas também serão excluídas; o cadastro permanente e os demais eventos não serão alterados.`,
      showCancelButton: true,
      confirmButtonText: "Excluir do evento",
      cancelButtonText: "Cancelar",
      customClass: { confirmButton: "confirm-danger" },
    });
    if (!confirmation.isConfirmed) return;
    this.http
      .delete<{ id: string; removedAssignments: number }>(
        `${this.api}/events/${eventId}/functions/${fn.id}`,
        { headers: this.headers() },
      )
      .subscribe({
        next: (r) => {
          if (this.selected?.id === eventId)
            this.selected.functions = (this.selected.functions || []).filter(
              (entry: any) => entry.id !== r.id,
            );
          this.load();
          this.successAlert(
            "Função excluída do evento",
            r.removedAssignments
              ? `${fn.name} e ${r.removedAssignments} alocação(ões) vinculada(s) foram removidas.`
              : `${fn.name} foi removida somente deste evento.`,
          );
        },
        error: (e) =>
          this.showError(e, "Não foi possível excluir a função do evento."),
      });
  }
  isAssistant(p: any) {
    return (this.selected?.assistants || []).some(
      (a: any) => a.userId === p.userId,
    );
  }
  assistantFor(participant: any) {
    return (this.selected?.assistants || []).find(
      (assistant: any) => assistant.userId === participant.userId,
    );
  }
  assistantFloorLabel(assistant: any) {
    if (assistant?.allFloors) return "Todos os andares";
    const assignedFloors = Array.isArray(assistant?.floors) && assistant.floors.length
      ? assistant.floors
      : assistant?.floor
        ? [assistant.floor]
        : [];
    if (assignedFloors.length)
      return assignedFloors
        .map((floor: any) => {
          const venue =
            typeof floor.venue === "string" ? floor.venue : floor.venue?.name;
          const building =
            typeof floor.building === "string"
              ? floor.building
              : floor.building?.name;
          return [venue, building || "Sem prédio", floor.name]
            .filter(Boolean)
            .join(" · ");
        })
        .join("; ");
    return "Andar não definido";
  }
  private async promptAssistantFloors(
    title: string,
    selectedFloorIds: string[] = [],
    allFloors = false,
  ): Promise<{ floorIds: string[]; allFloors: boolean } | null> {
    if (!this.availableFloors.length) {
      this.showError(
        null,
        "Cadastre um andar antes de definir a alocação do assistente.",
      );
      return null;
    }
    const floorOptions = this.availableFloors
      .map(
        (floor: any) =>
          `<label class="assistant-floor-option"><input class="assistant-floor-choice" type="checkbox" value="${this.escapePopupHtml(floor.id)}" ${selectedFloorIds.includes(floor.id) ? "checked" : ""}><span>${this.escapePopupHtml(floor.name)}</span></label>`,
      )
      .join("");
    const result = await Swal.fire<{
      floorIds: string[];
      allFloors: boolean;
    }>({
      title,
      html: `<div class="assistant-floor-picker"><label class="assistant-floor-option"><input id="assistant-all-floors" type="checkbox" ${allFloors ? "checked" : ""}><span>Todos os andares</span></label>${floorOptions}</div>`,
      customClass: {
        popup: "swal-form-popup",
        confirmButton: "save-action",
        cancelButton: "cancel-action",
      },
      showCancelButton: true,
      confirmButtonText: "Salvar",
      cancelButtonText: "Cancelar",
      focusConfirm: false,
      preConfirm: () => {
        const popup = Swal.getPopup();
        const selectAll =
          popup?.querySelector<HTMLInputElement>("#assistant-all-floors")
            ?.checked === true;
        const floorIds = Array.from(
          popup?.querySelectorAll<HTMLInputElement>(
            ".assistant-floor-choice:checked",
          ) || [],
        ).map((input) => input.value);
        if (!selectAll && !floorIds.length) {
          Swal.showValidationMessage(
            "Selecione um ou mais andares ou todos os andares.",
          );
          return false;
        }
        return { floorIds: selectAll ? [] : floorIds, allFloors: selectAll };
      },
    });
    return result.isConfirmed ? result.value || null : null;
  }
  toggleEditingParticipantFloor(floorId: string, event: Event) {
    const checked = (event.target as HTMLInputElement).checked;
    this.editingParticipantFloorIds = checked
      ? [...new Set([...this.editingParticipantFloorIds, floorId])]
      : this.editingParticipantFloorIds.filter((id) => id !== floorId);
  }
  async toggleAssistant(p: any) {
    const wasAssistant = this.isAssistant(p);
    let floorSelection: { floorIds: string[]; allFloors: boolean } | null =
      null;
    if (!wasAssistant) {
      floorSelection = await this.promptAssistantFloors(
        `Definir alocação para ${p.user?.name || "assistente"}`,
      );
      if (!floorSelection) return;
    }
    const req = wasAssistant
      ? this.http.delete(
          `${this.api}/events/${this.selected.id}/assistants/${p.userId}`,
          { headers: this.headers() },
        )
      : this.http.post(
          `${this.api}/events/${this.selected.id}/assistants`,
            { userId: p.userId, ...floorSelection },
          { headers: this.headers() },
        );
    req.subscribe({
      next: () => {
        this.refreshSelectedEvent();
        this.successAlert(
          wasAssistant ? "Assistente removido" : "Assistente designado",
          `${p.user?.name || "Membro da equipe"} foi atualizado.`,
        );
      },
      error: (e) =>
        this.showError(e, "Não foi possível atualizar a designação."),
    });
  }
  editAssistantFloor(assistant: any) {
    const participant = this.selected?.participations?.find(
      (entry: any) => entry.userId === assistant?.userId,
    );
    if (!participant) {
      this.showError(null, "Não foi possível localizar o assistente neste evento.");
      return;
    }
    this.editParticipant(participant);
  }
  async selectAssistantFloor(assistant: any) {
    const eventId = this.selected.id;
    const floorSelection = await this.promptAssistantFloors(
      `Definir alocação para ${assistant.user?.name || "assistente"}`,
      assistant.floorIds?.length
        ? assistant.floorIds
        : assistant.floor?.id
          ? [assistant.floor.id]
          : [],
      assistant.allFloors === true,
    );
    if (!floorSelection) return;
    this.http
      .put<any>(
        `${this.api}/events/${eventId}/assistants/${assistant.userId}/floor`,
        floorSelection,
        { headers: this.headers() },
      )
      .subscribe({
        next: () => {
          if (this.selected?.id === eventId) this.refreshSelectedEvent();
          else this.load();
          this.successAlert(
            "Alocação atualizada",
            `A alocação de ${assistant.user?.name || "assistente"} foi atualizada.`,
          );
        },
        error: (e) =>
          this.showError(e, "Não foi possível atualizar o andar do assistente."),
      });
  }
  beginAssignment(p: any) {
    this.selectedAssignmentUserId = p.userId;
    this.assignmentDrafts[p.userId] = {
      spaceId: this.participantSpaceIdFor(p) || "",
      functionId: this.activeFunctions[0]?.id || "",
      arrivalTime: "",
    };
  }
  addAssignment(p: any) {
    if (this.isAssistant(p)) {
      this.showError(null, "Assistente da coordenação atua somente na unidade e no andar, sem alocação em ambiente.");
      return;
    }
    this.editParticipant(p);
  }
  unassignOnPointerDown(event: PointerEvent, assignment: any) {
    if (!event.isPrimary || event.button !== 0) return;
    event.stopPropagation();
    this.unassignSpaceAssignment(assignment);
  }
  unassignOnClick(event: MouseEvent, assignment: any) {
    event.stopPropagation();
    if (event.detail === 0) this.unassignSpaceAssignment(assignment);
  }
  unassignParticipantOnPointerDown(event: PointerEvent, participant: any) {
    if (!event.isPrimary || event.button !== 0) return;
    event.stopPropagation();
    this.unassignParticipant(participant);
  }
  unassignParticipantOnClick(event: MouseEvent, participant: any) {
    event.stopPropagation();
    if (event.detail === 0) this.unassignParticipant(participant);
  }
  unassignSpaceAssignment(assignment: any) {
    const assignmentId = String(assignment?.assignmentId || "");
    const userId = String(assignment?.userId || assignment?.user?.id || "");
    if (!this.selected?.id || (!assignmentId && !userId)) {
      this.showError(null, "Não foi possível identificar a alocação deste ambiente. Atualize a tela e tente novamente.");
      return;
    }
    if (this.unassigningAssignmentId) return;
    this.unassigningAssignmentId = assignmentId || userId;
    const eventId = this.selected.id;
    const participation = this.selected.participations?.find(
      (entry: any) => entry.id === assignment.participationId || entry.userId === userId,
    );
    const previousAssignments = participation?.assignments || [];
    if (participation) {
      participation.assignments = assignmentId
        ? previousAssignments.filter((entry: any) => entry.id !== assignmentId)
        : [];
    }
    const request = assignmentId
      ? this.http.delete<any>(`${this.api}/events/${eventId}/assignments/${assignmentId}`, { headers: this.headers() })
      : this.http.delete<any>(`${this.api}/events/${eventId}/participants/${userId}/assignment`, { headers: this.headers() });
    request.subscribe({
        next: () => {
          this.unassigningAssignmentId = null;
          this.refreshSelectedEvent();
          void Swal.fire({
            toast: true,
            position: "top-end",
            icon: "success",
            title: `${assignment.name || "Membro da equipe"} desalocado`,
            text: "A alocação foi removida e a tela foi atualizada.",
            showConfirmButton: false,
            timer: 2200,
            timerProgressBar: true,
          });
        },
        error: (error) => {
          this.unassigningAssignmentId = null;
          if (participation) participation.assignments = previousAssignments;
          this.refreshSelectedEvent();
          this.showError(error, "Não foi possível desalocar o membro da equipe deste ambiente.");
        },
      });
  }
  unassignParticipant(participant: any) {
    const userId = String(participant?.userId || participant?.user?.id || "");
    if (!this.selected?.id || !userId) {
      this.showError(null, "Não foi possível identificar o membro da equipe desta alocação.");
      return;
    }
    if (this.unassigningAssignmentId) return;
    this.unassigningAssignmentId = userId;
    const previousAssignments = participant.assignments || [];
    participant.assignments = [];
    const eventId = this.selected.id;
    this.http
      .delete(`${this.api}/events/${eventId}/participants/${userId}/assignment`, { headers: this.headers() })
      .subscribe({
        next: () => {
          this.unassigningAssignmentId = null;
          this.refreshSelectedEvent();
          void Swal.fire({
            toast: true,
            position: "top-end",
            icon: "success",
            title: `${participant.user?.name || participant.name || "Membro da equipe"} desalocado`,
            showConfirmButton: false,
            timer: 2200,
            timerProgressBar: true,
          });
        },
        error: (e) => {
          this.unassigningAssignmentId = null;
          participant.assignments = previousAssignments;
          this.refreshSelectedEvent();
          this.showError(e, "Não foi possível remover a alocação.");
        },
      });
  }
  printScale() {
    window.print();
  }
  private roomStudentReportSpaces() {
    return (this.selected?.venues || [])
      .flatMap((venue: any) =>
        this.sortedBuildings(venue).flatMap((building: any) =>
          this.sortedFloors(building).flatMap((floor: any) =>
            this.floorSpaces(floor)
              .filter((space: any) => space.type === "SALA")
              .map((space: any) => ({
                ...space,
                location: [
                  venue.name,
                  building.name || "Prédio não informado",
                  floor.name,
                  space.name,
                ]
                  .filter(Boolean)
                  .join(" · "),
              })),
          ),
        ),
      )
      .sort((first: any, second: any) =>
        String(first.location).localeCompare(String(second.location), "pt-BR", {
          numeric: true,
          sensitivity: "base",
        }),
      );
  }
  printRoomStudentReport() {
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      this.showError(
        null,
        "Não foi possível abrir o relatório. Permita pop-ups para este site e tente novamente.",
      );
      return;
    }

    const event = this.selected || {};
    const dateValue = event.date ? new Date(event.date) : null;
    const eventDate =
      dateValue && !Number.isNaN(dateValue.getTime())
        ? dateValue.toLocaleDateString("pt-BR", { timeZone: "UTC" })
        : "Não informada";
    const rooms = this.roomStudentReportSpaces();
    const totals = rooms.reduce(
      (sum: any, room: any) => ({
        studentCapacity: sum.studentCapacity + Number(room.studentCapacity || 0),
        studentsPresent: sum.studentsPresent + Number(room.studentsPresent || 0),
        studentsAbsent: sum.studentsAbsent + Number(room.studentsAbsent || 0),
        studentsIncluded: sum.studentsIncluded + Number(room.studentsIncluded || 0),
        studentsTransferred:
          sum.studentsTransferred + Number(room.studentsTransferred || 0),
      }),
      {
        studentCapacity: 0,
        studentsPresent: 0,
        studentsAbsent: 0,
        studentsIncluded: 0,
        studentsTransferred: 0,
      },
    );
    const rows = rooms
      .map(
        (room: any) => `<tr>
          <td>${this.escapePopupHtml(room.location)}</td>
          <td class="number">${Number(room.studentCapacity || 0) || "—"}</td>
          <td class="number">${Number(room.studentsPresent || 0)}</td>
          <td class="number">${Number(room.studentsAbsent || 0)}</td>
          <td class="number">${Number(room.studentsIncluded || 0)}</td>
          <td class="number">${Number(room.studentsTransferred || 0)}</td>
        </tr>`,
      )
      .join("");
    const eventName = this.escapePopupHtml(event.name || "Evento");
    const html = `<!doctype html>
      <html lang="pt-BR">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>Relatório de alunos por sala - ${eventName}</title>
          <style>
            @page { size: A4 landscape; margin: 14mm; }
            * { box-sizing: border-box; }
            body { color: #172b4d; font: 12px Arial, sans-serif; margin: 0; }
            h1 { font-size: 20px; margin: 0 0 5px; }
            .subtitle { color: #526179; font-size: 13px; margin: 0 0 16px; }
            .totals { display: grid; gap: 8px; grid-template-columns: repeat(5, 1fr); margin: 0 0 18px; }
            .total { border: 1px solid #cbd5e1; padding: 10px; }
            .total strong { display: block; font-size: 17px; margin-top: 4px; }
            table { border-collapse: collapse; table-layout: fixed; width: 100%; }
            thead { display: table-header-group; }
            tfoot { display: table-row-group; }
            tr { break-inside: avoid; page-break-inside: avoid; }
            th, td { border: 1px solid #94a3b8; padding: 8px; text-align: left; }
            th { background: #eef2f7; font-size: 11px; text-transform: uppercase; }
            th:first-child { width: 46%; }
            th:not(:first-child) { width: 10.8%; }
            td.number { text-align: center; }
            tfoot th, tfoot td { background: #eef2f7; font-weight: 700; }
            @media screen { body { margin: 20px auto; max-width: 260mm; } }
          </style>
        </head>
        <body>
          <h1>Relatório de alunos por sala</h1>
          <p class="subtitle">${eventName} · Data: ${this.escapePopupHtml(eventDate)}</p>
          <section class="totals">
            <div class="total">Capacidade total<strong>${totals.studentCapacity}</strong></div>
            <div class="total">Presentes<strong>${totals.studentsPresent}</strong></div>
            <div class="total">Ausentes<strong>${totals.studentsAbsent}</strong></div>
            <div class="total">Incluídos<strong>${totals.studentsIncluded}</strong></div>
            <div class="total">Transferidos<strong>${totals.studentsTransferred}</strong></div>
          </section>
          <table>
            <thead>
              <tr>
                <th>Sala / localização</th>
                <th>Capacidade</th>
                <th>Presentes</th>
                <th>Ausentes</th>
                <th>Incluídos</th>
                <th>Transferidos</th>
              </tr>
            </thead>
            <tbody>
              ${rows || `<tr><td colspan="6">Nenhuma sala cadastrada no mapa do local.</td></tr>`}
            </tbody>
            <tfoot>
              <tr>
                <th>Total geral</th>
                <td class="number">${totals.studentCapacity}</td>
                <td class="number">${totals.studentsPresent}</td>
                <td class="number">${totals.studentsAbsent}</td>
                <td class="number">${totals.studentsIncluded}</td>
                <td class="number">${totals.studentsTransferred}</td>
              </tr>
            </tfoot>
          </table>
        </body>
      </html>`;

    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    window.setTimeout(() => {
      if (!printWindow.closed) printWindow.print();
    }, 250);
  }
  exportTeamSignatureList() {
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      this.showError(
        null,
        "Não foi possível abrir a lista. Permita pop-ups para este site e tente novamente.",
      );
      return;
    }

    const event = this.selected || {};
    const dateValue = event.date ? new Date(event.date) : null;
    const eventDate =
      dateValue && !Number.isNaN(dateValue.getTime())
        ? dateValue.toLocaleDateString("pt-BR", { timeZone: "UTC" })
        : "Não informada";
    const venues = Array.isArray(event.venues)
      ? event.venues
          .map((venue: any) =>
            [venue.name, venue.address].filter(Boolean).join(" — "),
          )
          .filter(Boolean)
          .join(", ")
      : "";
    const participants = [...(event.participations || [])].sort(
      (first, second) =>
        String(first.user?.name || "").localeCompare(
          String(second.user?.name || ""),
          "pt-BR",
        ),
    );
    const rows = participants
      .map(
        (participant) => `<tr>
          <td>${this.escapePopupHtml(participant.user?.name || "Membro da equipe")}</td>
          <td>${this.escapePopupHtml(this.formatBrazilianCpf(participant.user?.cpf) || "Não informado")}</td>
          <td class="signature"></td>
        </tr>`,
      )
      .join("");
    const eventName = this.escapePopupHtml(event.name || "Evento");
    const html = `<!doctype html>
      <html lang="pt-BR">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>Lista de assinatura - ${eventName}</title>
          <style>
            @page { size: A4 portrait; margin: 14mm; }
            * { box-sizing: border-box; }
            body { color: #172b4d; font: 12px Arial, sans-serif; margin: 0; }
            h1 { font-size: 20px; margin: 0 0 5px; }
            .subtitle { color: #526179; font-size: 13px; margin: 0 0 18px; }
            .event-details { border: 1px solid #cbd5e1; display: grid; gap: 7px 18px; grid-template-columns: 1fr 1fr; margin-bottom: 20px; padding: 12px; }
            .event-details p { margin: 0; overflow-wrap: anywhere; }
            table { border-collapse: collapse; table-layout: fixed; width: 100%; }
            thead { display: table-header-group; }
            tr { break-inside: avoid; page-break-inside: avoid; }
            th, td { border: 1px solid #94a3b8; padding: 8px; text-align: left; }
            th { background: #eef2f7; font-size: 11px; text-transform: uppercase; }
            th:nth-child(1) { width: 34%; }
            th:nth-child(2) { width: 25%; }
            th:nth-child(3) { width: 41%; }
            td { height: 23mm; }
            td.signature { vertical-align: bottom; }
            td.signature::after { border-bottom: 1px solid #64748b; content: ""; display: block; margin: 0 6px 4px; }
            @media screen { body { margin: 20px auto; max-width: 190mm; } }
          </style>
        </head>
        <body>
          <h1>Lista de assinatura da equipe</h1>
          <p class="subtitle">${eventName}</p>
          <section class="event-details">
            <p><strong>Banca:</strong> ${this.escapePopupHtml(event.organizer || "Não informada")}</p>
            <p><strong>Data:</strong> ${this.escapePopupHtml(eventDate)}</p>
            <p><strong>Local:</strong> ${this.escapePopupHtml(venues || "Não informado")}</p>
            <p><strong>Coordenação:</strong> ${this.escapePopupHtml(this.user?.name || "Não informada")}</p>
          </section>
          <table>
            <thead><tr><th>Nome</th><th>CPF</th><th>Assinatura</th></tr></thead>
            <tbody>${rows || `<tr><td colspan="3">Nenhum membro cadastrado neste evento.</td></tr>`}</tbody>
          </table>
        </body>
      </html>`;

    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    window.setTimeout(() => {
      if (!printWindow.closed) printWindow.print();
    }, 250);
  }
  changeAttendance(participant: any, attendance: string) {
    this.http
      .post<any>(
        `${this.api}/events/${this.selected.id}/presence`,
        { userId: participant.userId, attendance },
        { headers: this.headers() },
      )
      .subscribe({
        next: (r) => {
          participant.attendance = r.attendance;
          this.refreshSelectedEvent();
          this.successAlert(
            "Presença atualizada",
            "O status foi salvo para este evento.",
          );
        },
        error: (e) =>
          this.showError(e, "Não foi possível atualizar a presença."),
      });
  }
  toggleAttendance(participant: any) {
    this.changeAttendance(
      participant,
      participant.attendance === "PRESENTE" ? "FALTOU" : "PRESENTE",
    );
  }
  async setPaymentFromReport(event: any, participant: any, paymentDone: boolean) {
    if (!paymentDone) {
      this.savePaymentStatus(event.id, participant, false);
      return;
    }
    const result = await Swal.fire<any>({
      title: "Confirmar pagamento",
      html: `<div class="payment-receipt-popup">
        <p>Confirme o pagamento de <strong>${this.escapePopupHtml(participant.user?.name || "membro da equipe")}</strong>. O comprovante é opcional.</p>
        <label for="payment-receipt-file">Comprovante (PDF ou imagem)<input id="payment-receipt-file" type="file" accept="application/pdf,image/*"></label>
        <small id="payment-receipt-hint">${participant.paymentReceipt ? `Comprovante atual: ${this.escapePopupHtml(participant.paymentReceipt.fileName)}. Se não escolher outro, ele será mantido.` : "Comprovante não anexado. Você pode confirmar sem arquivo."}</small>
      </div>`,
      customClass: { popup: "swal-form-popup" },
      focusConfirm: false,
      showCancelButton: true,
      confirmButtonText: "Confirmar pagamento",
      cancelButtonText: "Cancelar",
      didOpen: () => {
        const input = document.getElementById("payment-receipt-file") as HTMLInputElement | null;
        input?.addEventListener("change", () => {
          const file = input.files?.[0];
          const hint = document.getElementById("payment-receipt-hint");
          if (hint && file) hint.textContent = `Arquivo selecionado: ${file.name}`;
        });
      },
      preConfirm: async () => {
        const input = document.getElementById("payment-receipt-file") as HTMLInputElement | null;
        const file = input?.files?.[0];
        if (!file) return {};
        if (file.size > 6 * 1024 * 1024) {
          Swal.showValidationMessage("O comprovante deve ter no máximo 6 MB.");
          return false;
        }
        const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
        const imageExtension = /\.(png|jpe?g|gif|webp|bmp|heic|heif)$/i.test(file.name);
        const isImage = file.type.startsWith("image/") || imageExtension;
        if (!isPdf && !isImage) {
          Swal.showValidationMessage("Selecione um arquivo PDF ou uma imagem.");
          return false;
        }
        const mimeType = isPdf
          ? "application/pdf"
          : file.type.startsWith("image/")
            ? file.type
            : "image/jpeg";
        try {
          const rawData = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ""));
            reader.onerror = () => reject(new Error("Falha ao ler arquivo"));
            reader.readAsDataURL(file);
          });
          const encodedContent = rawData.slice(rawData.indexOf(",") + 1);
          const data = `data:${mimeType};base64,${encodedContent}`;
          return { data, fileName: file.name, mimeType };
        } catch {
          Swal.showValidationMessage("Não foi possível ler o comprovante selecionado.");
          return false;
        }
      },
    });
    if (!result.isConfirmed) return;
    this.savePaymentStatus(event.id, participant, true, result.value || {});
  }
  private savePaymentStatus(
    eventId: string,
    participant: any,
    paymentDone: boolean,
    receipt: { data?: string; fileName?: string; mimeType?: string } = {},
  ) {
    const saveKey = `${eventId}:${participant.userId}`;
    this.paymentSaving[saveKey] = true;
    const body: any = { paymentDone };
    if (receipt.data) {
      body.paymentReceiptData = receipt.data;
      body.paymentReceiptName = receipt.fileName;
      body.paymentReceiptType = receipt.mimeType;
    }
    this.http
      .put<any>(
        `${this.api}/events/${eventId}/participants/${participant.userId}/payment`,
        body,
        { headers: this.headers() },
      )
      .subscribe({
        next: (r) => {
          const notificationFailed = r.paymentDone && !r.notificationSent;
          const updateParticipants = (participants: any[]) =>
            (participants || []).map((current) =>
              current.userId === participant.userId
                ? {
                    ...current,
                    paymentDone: r.paymentDone,
                    paymentNotificationFailed: notificationFailed,
                    paymentReceipt: r.paymentReceiptAttached
                      ? r.paymentReceipt || current.paymentReceipt
                      : null,
                  }
                : current,
            );
          const eventRow = this.events.find((current) => current.id === eventId);
          if (eventRow)
            eventRow.participations = updateParticipants(eventRow.participations);
          if (this.selected?.id === eventId && this.selected !== eventRow)
            this.selected.participations = updateParticipants(
              this.selected.participations,
            );
          this.paymentSaving[saveKey] = false;
          if (notificationFailed)
            void Swal.fire({
              icon: "warning",
              title: "Pagamento salvo; aviso pendente",
              text: `O status foi salvo. ${r.paymentReceiptAttached ? "Comprovante anexado." : "Comprovante não anexado."} Não foi possível confirmar o envio do aviso pelo WhatsApp. Você pode tentar novamente em Pagamentos.`,
              confirmButtonText: "OK",
            });
          else
            this.successAlert(
              "Pagamento atualizado",
              `${paymentDone ? "Pagamento marcado como realizado." : "Pagamento marcado como pendente."} ${r.paymentReceiptAttached ? "Comprovante anexado." : "Comprovante não anexado."}`,
            );
        },
        error: (e) => {
          this.paymentSaving[saveKey] = false;
          this.showError(e, "Não foi possível atualizar o pagamento.");
        },
      });
  }
  readonly checklistSaving = new Set<string>();
  toggleItem(item: any) {
    if (this.checklistSaving.has(item.id)) return;
    this.checklistSaving.add(item.id);
    this.http
      .post<any>(
        `${this.api}/events/${this.selected.id}/checklist/${item.id}/toggle`,
        {},
        { headers: this.headers() },
      )
      .pipe(finalize(() => this.checklistSaving.delete(item.id)))
      .subscribe({
        next: (updated) => {
          item.checked = updated.checked;
          this.refreshSelectedEvent();
        },
        error: (e) => this.showError(e, "Não foi possível atualizar a conferência do item."),
      });
  }
  editChecklistItem(item: any) {
    this.editingChecklistId = item.id;
    this.editingChecklistDescription = item.description;
    this.editingChecklistQuantity = item.quantity;
  }
  cancelChecklistEdit() {
    this.editingChecklistId = null;
    this.editingChecklistDescription = "";
    this.editingChecklistQuantity = 1;
  }
  saveChecklistItem(item: any) {
    this.http
      .put<any>(
        `${this.api}/events/${this.selected.id}/checklist/${item.id}`,
        {
          description: this.editingChecklistDescription.trim(),
          quantity: Number(this.editingChecklistQuantity),
        },
        { headers: this.headers() },
      )
      .subscribe({
        next: (r) => {
          Object.assign(item, r);
          this.cancelChecklistEdit();
          this.refreshSelectedEvent();
          this.successAlert(
            "Item atualizado",
            "O item do checklist foi salvo.",
          );
        },
        error: (e) => this.showError(e, "Não foi possível atualizar o item."),
      });
  }
  async deleteChecklistItem(item: any) {
    const confirmation = await Swal.fire({
      icon: "warning",
      title: "Excluir item?",
      text: `“${item.description}” será removido do checklist.`,
      showCancelButton: true,
      confirmButtonText: "Excluir item",
      cancelButtonText: "Cancelar",
      customClass: { confirmButton: "confirm-danger" },
    });
    if (!confirmation.isConfirmed) return;
    this.http
      .delete(`${this.api}/events/${this.selected.id}/checklist/${item.id}`, {
        headers: this.headers(),
      })
      .subscribe({
        next: () => {
          this.selected.checklist = this.selected.checklist.filter(
            (i: any) => i.id !== item.id,
          );
          this.refreshSelectedEvent();
          this.successAlert(
            "Item excluído",
            "O item foi removido do checklist.",
          );
        },
        error: (e) => this.showError(e, "Não foi possível excluir o item."),
      });
  }
  async addItem() {
    const values = await this.formPopup("Adicionar item ao checklist", [
      { name: "description", label: "Descrição do item", required: true },
      {
        name: "quantity",
        label: "Quantidade",
        type: "number",
        min: 1,
        step: 1,
        required: true,
      },
    ]);
    if (!values) return;
    this.http
      .post<any>(
        `${this.api}/events/${this.selected.id}/checklist`,
        { description: values.description, quantity: Number(values.quantity) },
        { headers: this.headers() },
      )
      .subscribe({
        next: (item) => {
          this.selected.checklist = [...(this.selected.checklist || []), item];
          this.refreshSelectedEvent();
          this.successAlert(
            "Item adicionado",
            `“${item.description}” foi salvo no checklist.`,
          );
        },
        error: (e) => this.showError(e, "Não foi possível adicionar o item."),
      });
  }
  successAlert(title: string, text: string) {
    this.feedback.success(title, text);
  }
  showError(error: any, fallback: string) {
    const message = error?.error?.message || fallback;
    if (error?.status === 401) {
      const sessionMessage =
        "Sua sessão expirou ou não é mais válida. Entre novamente.";
      this.logout();
      this.error = sessionMessage;
      this.feedback.error("Sessão encerrada", sessionMessage);
      return;
    }
    if (error?.status === 403 && String(message).includes("Defina o e-mail de acesso")) {
      this.logout();
      this.error = "Entre novamente para concluir a troca obrigatória das credenciais.";
      return;
    }
    if (error?.status === 403 && String(message).includes("Defina o e-mail de acesso")) {
      this.logout();
      this.error = "Entre novamente para concluir a troca obrigatória das credenciais.";
      return;
    }
    if (error?.status === 403 && this.user?.role === "COORDENADOR" && String(message).includes("Mensalidade pendente")) {
      this.subscriptionBlocked = true;
      this.activeSection = "profile";
      this.selected = null;
      localStorage.removeItem("selectedEventId");
    }
    this.error = message;
    this.feedback.error(
      "Não foi possível concluir",
      Array.isArray(message) ? message.join(", ") : message,
    );
  }
}
