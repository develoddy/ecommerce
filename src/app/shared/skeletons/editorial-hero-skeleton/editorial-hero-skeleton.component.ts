import { Component, ChangeDetectionStrategy } from '@angular/core';

@Component({
  selector: 'app-editorial-hero-skeleton',
  templateUrl: './editorial-hero-skeleton.component.html',
  styleUrls: [
    './styles/skeleton-layout.css',
    './styles/skeleton-responsive.css'
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class EditorialHeroSkeletonComponent {}
