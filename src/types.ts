import type { Feature, Geometry } from 'geojson';

export interface DrawnFeature extends Feature<Geometry> {
  id: string;
  properties: {
    id: string;
    shapeType: string;
    createdAt: string;
  };
}