import { Routes } from '@angular/router';

const flujo = { flujo: true };

export const routes: Routes = [
  { path: '', loadComponent: () => import('./pages/inicio').then((m) => m.Inicio) },
  { path: 'entrega', data: flujo, loadComponent: () => import('./pages/nueva-entrega').then((m) => m.NuevaEntrega) },
  { path: 'control', data: flujo, loadComponent: () => import('./pages/control').then((m) => m.Control) },
  { path: 'clientes', loadComponent: () => import('./pages/clientes').then((m) => m.Clientes) },
  { path: 'clientes/:id', loadComponent: () => import('./pages/cliente-detalle').then((m) => m.ClienteDetalle) },
  { path: 'productos', loadComponent: () => import('./pages/productos').then((m) => m.Productos) },
  { path: 'productos/:id', data: flujo, loadComponent: () => import('./pages/producto-form').then((m) => m.ProductoForm) },
  { path: 'camioneta', loadComponent: () => import('./pages/camioneta').then((m) => m.Camioneta) },
  { path: 'camioneta/cargar', data: flujo, loadComponent: () => import('./pages/carga').then((m) => m.Carga) },
  { path: 'camioneta/ajustar', data: flujo, loadComponent: () => import('./pages/ajuste').then((m) => m.Ajuste) },
  { path: 'mas', loadComponent: () => import('./pages/mas').then((m) => m.Mas) },
  { path: 'mas/reposicion', loadComponent: () => import('./pages/reposicion').then((m) => m.Reposicion) },
  { path: 'mas/reportes', loadComponent: () => import('./pages/reportes').then((m) => m.Reportes) },
  { path: 'mas/backup', loadComponent: () => import('./pages/backup').then((m) => m.Backup) },
  { path: '**', redirectTo: '' },
];
