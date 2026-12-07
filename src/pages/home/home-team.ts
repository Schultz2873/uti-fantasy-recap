import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { HomeDashboardData } from './home-dashboard-data';

@Component({
  selector: '[uti-home-team-link]',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'ui-team-link',
    role: 'button',
    tabindex: '0',
    '[attr.data-team-profile]': 'team()',
    'data-profile-open-season': '2026',
    '(click)': 'open()',
    '(keydown.enter)': 'open()',
    '(keydown.space)': '$event.preventDefault(); open()',
  },
  template: '{{ team() }}',
})
export class HomeTeamLink {
  readonly team = input.required<string>();

  protected open() {
    location.href = 'team.html?team=' + encodeURIComponent(this.team());
  }
}

@Component({
  selector: 'uti-home-team-photo',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
  template: `
    @if (logo(); as src) {
      <img [class]="photoClass()" [src]="src" alt="" loading="lazy">
    } @else {
      <span [class]="photoClass() + ' ui-team-initials'" aria-hidden="true">{{ initials() }}</span>
    }
  `,
})
export class HomeTeamPhoto {
  private readonly data = inject(HomeDashboardData);
  readonly team = input.required<string>();
  readonly photoClass = input('ui-team-photo');
  protected readonly logo = computed(() => this.data.teamLogo(this.team()));
  protected readonly initials = computed(() => this.team().split(/\s+/).slice(0, 2).map(word => word[0]).join(''));
}
