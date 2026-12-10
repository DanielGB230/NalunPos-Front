import type { OnInit } from '@angular/core';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AppDatePipe } from '@nalunpos/shared/util';
import { TenantApiService } from '../../../tenants/data-access/tenant-api.service';
import {
  TENANT_STATUS_LABELS,
  type TenantDto,
  type TenantStatus,
} from '../../../tenants/models/tenant.model';

interface KpiStat {
  title: string;
  value: string;
  change: string;
  isPositive: boolean;
  icon: string;
  color: string;
}

@Component({
  selector: 'app-dashboard-overview',
  standalone: true,
  imports: [AppDatePipe, RouterLink],
  templateUrl: './dashboard-overview.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardOverviewComponent implements OnInit {
  private readonly tenantApiService = inject(TenantApiService);

  protected readonly recentTenants = signal<TenantDto[]>([]);
  protected readonly totalTenantsCount = signal<number>(0);
  protected readonly isLoading = signal<boolean>(false);

  // ── Mapas tipados de estado para UI (cero comparaciones sueltas) ──
  protected readonly statusLabels = TENANT_STATUS_LABELS;
  protected readonly statusBadgeClasses: Record<TenantStatus, string> = {
    Active: 'bg-emerald-100 text-emerald-700 border-emerald-200',
    PendingProvisioning: 'bg-amber-100 text-amber-700 border-amber-200',
    Suspended: 'bg-slate-100 text-slate-700 border-slate-200',
  };

  protected readonly kpiStats = signal<KpiStat[]>([
    {
      title: 'Tenants Activos',
      value: '12',
      change: '+25% este mes',
      isPositive: true,
      icon: 'tenants',
      color: 'from-purple-500/20 to-indigo-500/20 border-purple-500/30 text-purple-400',
    },
    {
      title: 'Ingreso Recurrente (MRR)',
      value: 'S/ 8,450',
      change: '+18.2% vs mes anterior',
      isPositive: true,
      icon: 'mrr',
      color: 'from-emerald-500/20 to-teal-500/20 border-emerald-500/30 text-emerald-400',
    },
    {
      title: 'Usuarios Globales',
      value: '148',
      change: '+12 nuevos hoy',
      isPositive: true,
      icon: 'users',
      color: 'from-sky-500/20 to-blue-500/20 border-sky-500/30 text-sky-400',
    },
    {
      title: 'Salud de Plataforma',
      value: '99.98%',
      change: 'Uptime excelente',
      isPositive: true,
      icon: 'uptime',
      color: 'from-amber-500/20 to-orange-500/20 border-amber-500/30 text-amber-400',
    },
  ]);

  ngOnInit(): void {
    this.loadRecentTenants();
  }

  private loadRecentTenants(): void {
    this.isLoading.set(true);
    this.tenantApiService.getTenants({ PageNumber: 1, PageSize: 5 }).subscribe({
      next: (result) => {
        this.recentTenants.set(result.items);
        this.totalTenantsCount.set(result.totalCount);
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
      },
    });
  }
}
