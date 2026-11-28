import { bootstrapApplication } from '@angular/platform-browser';
import { provideZoneChangeDetection } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { AppComponent } from './app/app.component';
bootstrapApplication(AppComponent,{providers:[provideZoneChangeDetection(),provideHttpClient(),provideAnimationsAsync()]}).catch(console.error);
