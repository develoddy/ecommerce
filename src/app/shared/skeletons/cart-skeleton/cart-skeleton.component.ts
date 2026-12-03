import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';

@Component({
  selector: 'app-cart-skeleton',
  templateUrl: './cart-skeleton.component.html',
  styleUrls: ['./cart-skeleton.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CartSkeletonComponent implements OnInit {

  constructor() { }

  ngOnInit(): void {
  }

}
