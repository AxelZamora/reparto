import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Header } from '../ui/header';

@Component({
  imports: [RouterLink, Header],
  template: `
    <app-header titulo="Más" />
    <div class="pad stack">
      <a class="card fila-card menu" routerLink="/mas/reposicion">
        <div class="grow">
          <div class="tit">Reposición</div>
          <div class="sub">Qué pedir para volver a llenar la camioneta</div>
        </div>
        <span class="flecha">›</span>
      </a>
      <a class="card fila-card menu" routerLink="/mas/reportes">
        <div class="grow">
          <div class="tit">Reportes</div>
          <div class="sub">Ventas, margen, deuda y consignación</div>
        </div>
        <span class="flecha">›</span>
      </a>
      <a class="card fila-card menu" routerLink="/mas/backup">
        <div class="grow">
          <div class="tit">Backup</div>
          <div class="sub">Guardar o recuperar todos los datos</div>
        </div>
        <span class="flecha">›</span>
      </a>
    </div>
  `,
})
export class Mas {}
