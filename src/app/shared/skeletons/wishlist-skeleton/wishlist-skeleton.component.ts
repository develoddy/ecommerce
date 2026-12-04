import {
  ChangeDetectionStrategy,
  Component
} from '@angular/core';

@Component({
  selector: 'app-wishlist-skeleton',
  templateUrl: './wishlist-skeleton.component.html',
  styleUrls: [
    './wishlist-skeleton.component.css',
    './styles/wishlist-skeleton-responsive.css'
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class WishlistSkeletonComponent {
  readonly items = Array.from({ length: 4 }, (_, index) => index);
}
