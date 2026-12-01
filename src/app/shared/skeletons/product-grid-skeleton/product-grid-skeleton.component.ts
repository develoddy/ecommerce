import {
  ChangeDetectionStrategy,
  Component,
  Input
} from '@angular/core';

@Component({
  selector: 'app-product-grid-skeleton',
  templateUrl: './product-grid-skeleton.component.html',
  styleUrls: ['./product-grid-skeleton.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ProductGridSkeletonComponent {
  @Input() gridClasses = 'row-cols-2 row-cols-md-4';

  readonly items = Array.from({ length: 4 }, (_, index) => index);
}
