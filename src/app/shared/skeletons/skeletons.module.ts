import { WishlistSkeletonComponent } from './wishlist-skeleton/wishlist-skeleton.component';
import { EditorialHeroSkeletonComponent } from './editorial-hero-skeleton/editorial-hero-skeleton.component';
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';

import { ProductSliderSkeletonComponent } from './product-slider-skeleton/product-slider-skeleton.component';
import { ProductSingleSkeletonComponent } from './product-single-skeleton/product-single-skeleton.component';
import { ProductDetailSkeletonComponent } from './product-detail-skeleton/product-detail-skeleton.component';
import { ProductGridSkeletonComponent } from './product-grid-skeleton/product-grid-skeleton.component';
import { CartSkeletonComponent } from './cart-skeleton/cart-skeleton.component';
import { MinicartSkeletonComponent } from './minicart-skeleton/minicart-skeleton.component';

@NgModule({
  declarations: [
    ProductSliderSkeletonComponent,
    ProductSingleSkeletonComponent,
    ProductDetailSkeletonComponent,
    ProductGridSkeletonComponent,
    CartSkeletonComponent,
    MinicartSkeletonComponent,
    EditorialHeroSkeletonComponent,
    WishlistSkeletonComponent
  ],
  imports: [
    CommonModule
  ],
  exports: [
    CartSkeletonComponent,
    ProductSliderSkeletonComponent,
    ProductSingleSkeletonComponent,
    ProductDetailSkeletonComponent,
    ProductGridSkeletonComponent,
    MinicartSkeletonComponent,
    EditorialHeroSkeletonComponent,
    WishlistSkeletonComponent
  ]
})
export class SkeletonsModule { }
