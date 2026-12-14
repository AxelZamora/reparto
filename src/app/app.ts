import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { Ui } from './ui/ui.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './app.html',
})
export class App {
  readonly ui = inject(Ui);
  /** Las pantallas de flujo (entrega, control, formularios) ocultan la barra inferior. */
  readonly flujo = signal(false);

  constructor() {
    const router = inject(Router);
    const route = inject(ActivatedRoute);
    router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => {
      let r = route.snapshot;
      while (r.firstChild) r = r.firstChild;
      this.flujo.set(!!r.data['flujo']);
      window.scrollTo(0, 0);
    });
  }
}
