const mlbPhotos = 'https://img.mlbstatic.com/mlb-photos/image/upload';

export const mlbHeadshotPlaceholder = mlbPhotos + '/w_120,q_auto:best/v1/people/generic/headshot/67/current';

export function mlbHeadshot(mlbId: number | string, width: number): string {
  return mlbPhotos + `/d_people:generic:headshot:67:current.png/w_${width},q_auto:best/v1/people/${mlbId}/headshot/67/current`;
}
