import { Component, input, model } from '@angular/core';

/** Contador con −/+ grandes y número editable en el medio (teclado numérico). */
@Component({
  selector: 'app-stepper',
  template: `
    <div class="stepper" [class.activo]="valor() > 0">
      <button type="button" class="st-btn" (click)="poner(valor() - 1)" [disabled]="valor() <= min()" aria-label="Restar">−</button>
      <input
        class="st-val"
        type="text"
        inputmode="numeric"
        pattern="[0-9]*"
        [value]="valor()"
        (focus)="$any($event.target).select()"
        (input)="escribir($event)"
        (blur)="$any($event.target).value = valor()"
        [attr.aria-label]="etiqueta()"
      />
      <button type="button" class="st-btn" (click)="poner(valor() + 1)" aria-label="Sumar">+</button>
    </div>
    @if (etiqueta()) {
      <div class="st-label">{{ etiqueta() }}</div>
    }
  `,
  host: { class: 'stepper-wrap' },
})
export class Stepper {
  readonly valor = model(0);
  readonly min = input(0);
  readonly max = input<number | null>(null);
  readonly etiqueta = input('');

  poner(v: number) {
    const max = this.max();
    v = Math.max(this.min(), v);
    if (max != null) v = Math.min(max, v);
    this.valor.set(v);
  }

  escribir(ev: Event) {
    const v = parseInt((ev.target as HTMLInputElement).value.replace(/\D/g, ''), 10);
    if (!isNaN(v)) this.poner(v);
  }
}
