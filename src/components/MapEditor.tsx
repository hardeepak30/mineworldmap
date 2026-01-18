import React, { useState, useRef, useEffect } from 'react';
import { MapContainer, TileLayer, FeatureGroup, GeoJSON, useMap } from 'react-leaflet';
import { EditControl } from 'react-leaflet-draw';
import L from 'leaflet';
import * as turf from '@turf/turf';
import { v4 as uuidv4 } from 'uuid';
import type { DrawnFeature } from '../types';
import { SHAPE_LIMITS } from '../config';
import { processSpatialConstraints } from '../utils/spatialUtils';

// --- Custom Save Button Control ---
const SaveControl = ({ onExport }: { onExport: () => void }) => {
  const map = useMap();

  useEffect(() => {
    // 1. Define the custom control
    const Control = L.Control.extend({
      onAdd: () => {
        const container = L.DomUtil.create('div', 'leaflet-bar leaflet-control leaflet-control-custom');
        
        const button = L.DomUtil.create('a', '', container);
        button.innerHTML = '💾'; // Floppy Disk Icon
        button.href = '#';
        button.title = 'Export GeoJSON';
        button.style.width = '30px';
        button.style.height = '30px';
        button.style.lineHeight = '30px';
        button.style.textAlign = 'center';
        button.style.fontSize = '18px';
        button.style.backgroundColor = 'white';
        button.style.cursor = 'pointer';
        button.style.display = 'block';
        button.style.textDecoration = 'none';
        button.style.color = 'black';

        L.DomEvent.disableClickPropagation(container);

        button.onclick = (e) => {
          e.preventDefault();
          onExport();
        };

        return container;
      }
    });

    // 2. Add it to the map
    const saveControl = new Control({ position: 'topleft' });
    map.addControl(saveControl);

    // 3. Cleanup on unmount
    return () => {
      map.removeControl(saveControl);
    };
  }, [map, onExport]);

  return null;
};

const MapEditor: React.FC = () => {
  const [features, setFeatures] = useState<DrawnFeature[]>([]);
  const featureGroupRef = useRef<L.FeatureGroup>(null);

  // --- Export Logic ---
  const handleExport = () => {
    if (features.length === 0) {
      alert("No features to export.");
      return;
    }

    const featureCollection = {
      type: "FeatureCollection",
      features: features
    };

    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(featureCollection, null, 2));
    const downloadAnchorNode = document.createElement('a');
    downloadAnchorNode.setAttribute("href", dataStr);
    downloadAnchorNode.setAttribute("download", "map_features.geojson");
    document.body.appendChild(downloadAnchorNode);
    downloadAnchorNode.click();
    downloadAnchorNode.remove();
  };

  const onCreated = (e: any) => {
    const layerType = e.layerType;
    const layer = e.layer;

    // 1. Limit Check
    const currentCount = features.filter(f => f.properties.shapeType === layerType).length;
    // @ts-ignore
    const limit = SHAPE_LIMITS[layerType];

    if (currentCount >= limit) {
      alert(`Limit reached for ${layerType}. Max allowed: ${limit}`);
      if (featureGroupRef.current) featureGroupRef.current.removeLayer(layer);
      return;
    }

    // 2. Geometry Prep
    let rawGeoJSON = layer.toGeoJSON();

    if (layerType === 'circle') {
      const radius = layer.getRadius();
      const center = [rawGeoJSON.geometry.coordinates[0], rawGeoJSON.geometry.coordinates[1]];
      const circlePoly = turf.circle(center, radius, { units: 'meters' });
      rawGeoJSON = circlePoly;
    }

    // 3. Spatial Logic
    const processedGeometry = processSpatialConstraints(rawGeoJSON, features, layerType);

    if (!processedGeometry) {
      alert('Error: Shape fully encloses or is enclosed by another shape.');
      if (featureGroupRef.current) featureGroupRef.current.removeLayer(layer);
      return;
    }

    // 4. Save
    if (featureGroupRef.current) {
      featureGroupRef.current.removeLayer(layer);
    }

    const newFeature: DrawnFeature = {
      ...processedGeometry,
      id: uuidv4(),
      properties: {
        id: uuidv4(),
        shapeType: layerType,
        createdAt: new Date().toISOString(),
      },
    };

    setFeatures((prev) => [...prev, newFeature]);
  };

  return (
    <div style={{ height: '100vh', width: '100vw' }}>
      <MapContainer center={[51.505, -0.09]} zoom={13} style={{ height: '100%', width: '100%' }}>
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; OpenStreetMap contributors'
        />
        
        {/* Export Button (will appear below draw tools) */}
    
        <SaveControl onExport={handleExport} />

        <FeatureGroup ref={featureGroupRef}>
          <EditControl
            position="topleft"
            onCreated={onCreated}
            draw={{
              rectangle: true,
              polygon: true,
              circle: true,
              polyline: true,
              marker: false,
              circlemarker: false
            }}
            // FIXED: Use empty objects {} instead of true
            edit={{ 
              edit: {}, 
            }} 
          />
        </FeatureGroup>

        {features.map((f) => (
          <GeoJSON 
            key={f.id} 
            data={f} 
            style={() => ({
              color: f.properties.shapeType === 'polyline' ? '#3388ff' : '#ff3333',
              weight: 2,
              fillOpacity: 0.2
            })} 
          />
        ))}
      </MapContainer>
    </div>
  );
};

export default MapEditor;