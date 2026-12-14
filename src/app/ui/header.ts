import { Location } from '@angular/common';
import { Component, inject, input, output } from '@angular/core';
import { Router } from '@angular/router';

@Component({
  selector: 'app-header',
  template: `
    <header class="top">
      @if (atras()) {
        <button type="button" class="top-back" (click)="volver()" aria-label="Volver">‹</button>
      }
      <h1>{{ titulo() }}</h1>
      <ng-content />
    </header>
  `,
})
export class Header {
  readonly titulo = input.required<string>();
  readonly atras = input(false);
  /** Si es true, el botón volver solo emite (volverClick) y la pantalla decide qué hacer. */
  readonly volverPropio = input(false);
  readonly volverClick = output<void>();
  private loc = inject(Location);
  private router = inject(Router);

  volver() {
    if (this.volverPropio()) {
      this.volverClick.emit();
      return;
    }
    // Si se abrió directo en esta pantalla no hay historial: ir al inicio.
    if (history.length > 1) this.loc.back();
    else this.router.navigateByUrl('/');
  }
}
