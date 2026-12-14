import { Component, computed } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ultimoBackup } from '../core/backup';
import { totalControl, totalVentaEntrega } from '../core/calc';
import { db } from '../core/db';
import { diasDesde, diaLocal, fecha } from '../core/format';
import { live } from '../core/live';
import { PIPES } from '../ui/pipes';

@Component({
  imports: [RouterLink, ...PIPES],
  template: `
    <header class="top"><h1>Reparto</h1><span class="top-sub">{{ hoyTexto }}</span></header>

    <div class="pad stack">
      <a routerLink="/entrega" class="btn primario gigante">＋ Nueva entrega</a>
      <a routerLink="/control" class="btn gigante secundario">Control de consignación</a>

      <section class="card">
        <h2 class="card-tit">Hoy</h2>
        <div class="kpis">
          <div class="kpi"><span class="kpi-n">{{ resumen().entregas }}</span><span class="kpi-l">entregas</span></div>
          <div class="kpi"><span class="kpi-n">{{ resumen().vendido | pesos }}</span><span class="kpi-l">vendido</span></div>
          <div class="kpi"><span class="kpi-n ok">{{ resumen().cobrado | pesos }}</span><span class="kpi-l">cobrado</span></div>
        </div>
      </section>

      <a routerLink="/mas/backup" class="card aviso-backup" [class.alerta]="backupViejo()">
        <strong>{{ textoBackup() }}</strong>
        <span>{{ backupViejo() ? 'Hacé un backup ahora ›' : 'Ver backup ›' }}</span>
      </a>
    </div>
  `,
})
export class Inicio {
  readonly hoyTexto = fecha(new Date());
  private hoy = diaLocal(new Date());

  // Los datos de hoy: se filtra por el índice de fecha desde las 00:00 locales.
  private desde = new Date(new Date().setHours(0, 0, 0, 0)).toISOString();
  private entregas = live(() => db.entregas.where('fecha').aboveOrEqual(this.desde).toArray(), []);
  private controles = live(() => db.controles.where('fecha').aboveOrEqual(this.desde).toArray(), []);
  private pagos = live(() => db.pagos.where('fecha').aboveOrEqual(this.desde).toArray(), []);

  readonly resumen = computed(() => {
    const es = this.entregas().filter((e) => diaLocal(e.fecha) === this.hoy);
    const cs = this.controles().filter((c) => diaLocal(c.fecha) === this.hoy);
    const ps = this.pagos().filter((p) => diaLocal(p.fecha) === this.hoy);
    return {
      entregas: es.length,
      vendido: es.reduce((s, e) => s + totalVentaEntrega(e), 0) + cs.reduce((s, c) => s + totalControl(c), 0),
      cobrado: ps.reduce((s, p) => s + p.monto, 0),
    };
  });

  private dias = computed(() => diasDesde(ultimoBackup()));
  readonly backupViejo = computed(() => {
    const d = this.dias();
    return d == null || d > 7;
  });
  readonly textoBackup = computed(() => {
    const d = this.dias();
    if (d == null) return 'Nunca hiciste un backup';
    if (d === 0) return 'Último backup: hoy';
    if (d === 1) return 'Último backup: ayer';
    return `Último backup: hace ${d} días`;
  });
}
