import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';

@Component({
  selector: 'app-product-detail-skeleton',
  templateUrl: './product-detail-skeleton.component.html',
  styleUrls: ['./product-detail-skeleton.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ProductDetailSkeletonComponent implements OnInit {

  constructor() { }

  ngOnInit(): void {
  }

}
