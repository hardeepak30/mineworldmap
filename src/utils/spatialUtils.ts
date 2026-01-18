import * as turf from '@turf/turf';
import type { DrawnFeature } from '../types';

export const processSpatialConstraints = (
  newGeoJSON: any,
  existingFeatures: DrawnFeature[],
  layerType: string
): any | null => {
  // RULE: LineStrings are exempt from overlap checks
  if (layerType === 'polyline') {
    return newGeoJSON;
  }

  let candidatePoly = newGeoJSON;

  for (const existing of existingFeatures) {
    const existingType = existing.properties.shapeType;
    
    // Skip LineStrings
    if (existingType === 'polyline') continue;

    const existingPoly = existing as any;

    // 1. Check Intersection
    const intersection = turf.intersect(
      turf.featureCollection([candidatePoly, existingPoly])
    );

    if (intersection) {
      const intersectionArea = turf.area(intersection);
      const candidateArea = turf.area(candidatePoly);
      const existingArea = turf.area(existingPoly);

      // RULE: Block if New Shape is INSIDE Existing Shape
      if (intersectionArea >= candidateArea * 0.99) {
        return null; // Block (Enclosed)
      }

      // RULE: Block if New Shape FULLY SURROUNDS Existing Shape
      if (intersectionArea >= existingArea * 0.99) {
        return null; // Block (Enclosing another)
      }

      // RULE: Partial Overlap -> Trim (Auto-cut)
      const difference = turf.difference(
        turf.featureCollection([candidatePoly, existingPoly])
      );

      if (!difference) {
        return null;
      }

      candidatePoly = difference;
    }
  }

  return candidatePoly;
};