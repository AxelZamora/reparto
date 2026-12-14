import { Pipe, PipeTransform } from '@angular/core';
import { cajasUnidades, fecha, hora, pesos } from '../core/format';

@Pipe({ name: 'pesos' })
export class PesosPipe implements PipeTransform {
  transform(c: number | null | undefined) {
    return pesos(c);
  }
}

@Pipe({ name: 'fecha' })
export class FechaPipe implements PipeTransform {
  transform(iso: string, conHora = false) {
    return conHora ? `${fecha(iso)} ${hora(iso)}` : fecha(iso);
  }
}

@Pipe({ name: 'cj' })
export class CajasPipe implements PipeTransform {
  transform(unidades: number, porCaja?: number) {
    return cajasUnidades(unidades, porCaja);
  }
}

export const PIPES = [PesosPipe, FechaPipe, CajasPipe];
