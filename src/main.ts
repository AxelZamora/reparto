import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

// Pedirle a Android que no borre los datos (IndexedDB) cuando se queda sin espacio.
navigator.storage?.persist?.().catch(() => {});

bootstrapApplication(App, appConfig).catch((err) => console.error(err));
