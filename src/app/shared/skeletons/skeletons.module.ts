import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';

import { ProductSliderSkeletonComponent } from './product-slider-skeleton/product-slider-skeleton.component';
import { ProductSingleSkeletonComponent } from './product-single-skeleton/product-single-skeleton.component';
import { ProductDetailSkeletonComponent } from './product-detail-skeleton/product-detail-skeleton.component';
import { ProductGridSkeletonComponent } from './product-grid-skeleton/product-grid-skeleton.component';

@NgModule({
  declarations: [
    ProductSliderSkeletonComponent,
    ProductSingleSkeletonComponent,
    ProductDetailSkeletonComponent,
    ProductGridSkeletonComponent
  ],
  imports: [
    CommonModule
  ],
  exports: [
    ProductSliderSkeletonComponent,
    ProductSingleSkeletonComponent,
    ProductDetailSkeletonComponent,
    ProductGridSkeletonComponent
  ]
})
export class SkeletonsModule { }
