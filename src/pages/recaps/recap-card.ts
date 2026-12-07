import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export interface Recap {
  week: number;
  label: string;
  title: string;
  summary: string;
  href: string;
  tags?: string[];
}

@Component({
  selector: 'li[uti-recap-card]',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let entry = recap();
    <span class="ui-recap-week"><small>Week</small>{{ entry.week }}</span>
    <div class="ui-recap-body">
      <span class="ui-label">{{ entry.label }}</span>
      <a [href]="entry.href">{{ entry.title }}</a>
      <p>{{ entry.summary }}</p>
      @if (entry.tags?.length) {
        <div class="ui-recap-tags">
          @for (tag of entry.tags; track $index) {
            <span>{{ tag }}</span>
          }
        </div>
      }
    </div>
  `,
})
export class RecapCard {
  readonly recap = input.required<Recap>();
}
