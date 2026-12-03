import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';

@Component({
  selector: 'app-minicart-skeleton',
  templateUrl: './minicart-skeleton.component.html',
  styleUrls: ['./minicart-skeleton.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MinicartSkeletonComponent implements OnInit {

  constructor() { }

  ngOnInit(): void {
  }

}
