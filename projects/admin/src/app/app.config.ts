import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter } from '@angular/router';
import {
  IndexedDbOrderPersistence,
  MockAdminOrderService,
  ORDER_CHANGE_ORIGIN,
  ORDER_PERSISTENCE,
} from '@raizes/data';

import { AdminNotificationService } from './admin-notification.service';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    { provide: ORDER_PERSISTENCE, useExisting: IndexedDbOrderPersistence },
    { provide: ORDER_CHANGE_ORIGIN, useValue: 'admin' },
    provideAppInitializer(() => inject(MockAdminOrderService).initialize()),
    provideAppInitializer(() => inject(AdminNotificationService).initialize()),
  ],
};
