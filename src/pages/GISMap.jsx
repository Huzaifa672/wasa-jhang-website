
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  MapContainer,
  TileLayer,
  GeoJSON,
  ZoomControl,
  ScaleControl,
  CircleMarker,
  Polyline,
  Polygon,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import L from 'leaflet';
import { supabase } from '../lib/supabase';
import { Link } from 'react-router-dom';
import {
  Layers,
  Search,
  Maximize,
  Minimize,
  LocateFixed,
  Home,
  RotateCcw,
  Ruler,
  Square,
  X,
  MapPin,
  Check,
  Loader2,
} from 'lucide-react';
import 'leaflet/dist/leaflet.css';

const DEFAULT_CENTER = [31.27, 72.33];
const DEFAULT_ZOOM = 11;

const BASEMAPS = [
  {
    id: 'standard',
    name: 'OpenStreetMap',
    description: 'Standard street map',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    subdomains: 'abc',
  },
  {
    id: 'light',
    name: 'CartoDB Light',
    description: 'Clean light map',
    url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
    attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
    subdomains: 'abcd',
  },
  {
    id: 'satellite',
    name: 'Esri Satellite',
    description: 'Satellite imagery',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri',
  },
];

const STYLE_PALETTE = [
  {
    pointColor: '#2563eb',
    lineColor: '#2563eb',
    polygonFillColor: '#60a5fa',
    polygonBorderColor: '#1d4ed8',
  },
  {
    pointColor: '#d97706',
    lineColor: '#d97706',
    polygonFillColor: '#fbbf24',
    polygonBorderColor: '#b45309',
  },
  {
    pointColor: '#0f766e',
    lineColor: '#0f766e',
    polygonFillColor: '#5eead4',
    polygonBorderColor: '#0f766e',
  },
  {
    pointColor: '#dc2626',
    lineColor: '#dc2626',
    polygonFillColor: '#ef4444',
    polygonBorderColor: '#991b1b',
  },
];

function getDefaultStyle(index) {
  return STYLE_PALETTE[index % STYLE_PALETTE.length];
}

function getLayerStyle(layer, index) {
  const defaults = getDefaultStyle(index);
  const savedStyle = layer.style_config || {};

  return {
    ...defaults,
    ...savedStyle,
  };
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function createPopup(feature) {
  const properties = feature?.properties || {};

  const entries = Object.entries(properties)
    .filter(([, value]) => value !== null && value !== undefined && value !== '')
    .slice(0, 15);

  if (!entries.length) {
    return '<div><strong>GIS Feature</strong><p>No additional information available.</p></div>';
  }

  const rows = entries
    .map(([key, value]) => {
      const label = key.replaceAll('_', ' ');
      const safeValue =
        typeof value === 'object' ? JSON.stringify(value) : String(value);

      return `<div style="margin-bottom:7px;"><strong style="text-transform:capitalize;">${escapeHtml(label)}:</strong> <span>${escapeHtml(safeValue)}</span></div>`;
    })
    .join('');

  return `<div style="min-width:180px;max-width:280px;font-size:13px;"><h3 style="font-weight:700;margin:0 0 10px;color:#073b5c;">GIS Information</h3>${rows}</div>`;
}

function featureStyle(feature, style) {
  const type = feature?.geometry?.type || '';
  const isPolygon = type.includes('Polygon');

  return {
    color: isPolygon ? style.polygonBorderColor : style.lineColor,
    weight: 2.5,
    opacity: 0.9,
    fillColor: style.polygonFillColor,
    fillOpacity: isPolygon ? 0.2 : 0,
  };
}

function handleFeature(feature, layer) {
  layer.bindPopup(createPopup(feature));
}

function FitMapToLayers({ activeLayers }) {
  const map = useMap();
  const firstFit = useRef(false);

  useEffect(() => {
    if (firstFit.current || !activeLayers.length) return;

    const bounds = L.latLngBounds([]);

    activeLayers.forEach((item) => {
      const layerBounds = L.geoJSON(item.data).getBounds();

      if (layerBounds.isValid()) {
        bounds.extend(layerBounds);
      }
    });

    if (bounds.isValid()) {
      map.fitBounds(bounds, {
        padding: [35, 35],
        maxZoom: 14,
      });

      firstFit.current = true;
    }
  }, [activeLayers, map]);

  return null;
}

function MapBridge({ onReady, onMove, onMapClick, measureMode }) {
  const map = useMap();

  useEffect(() => {
    onReady(map);
  }, [map, onReady]);

  useMapEvents({
    mousemove(event) {
      onMove(event.latlng);
    },
    click(event) {
      if (measureMode) {
        onMapClick(event.latlng);
      }
    },
  });

  return null;
}

function formatDistance(meters) {
  if (meters < 1000) return `${meters.toFixed(1)} m`;
  return `${(meters / 1000).toFixed(2)} km`;
}

function calculateArea(points) {
  if (points.length < 3) return 0;

  const radius = 6378137;
  let total = 0;

  for (let i = 0; i < points.length; i += 1) {
    const current = points[i];
    const next = points[(i + 1) % points.length];

    total +=
      ((next.lng - current.lng) * Math.PI / 180) *
      (2 +
        Math.sin(current.lat * Math.PI / 180) +
        Math.sin(next.lat * Math.PI / 180));
  }

  return Math.abs((total * radius * radius) / 2);
}

function MapTools({
  map,
  onDefaultView,
  onLocate,
  onToggleFullscreen,
  isFullscreen,
  measureMode,
  setMeasureMode,
  clearMeasurement,
}) {
  const buttonClass =
    'flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:bg-slate-50 hover:text-[#075985]';

  return (
    <div className="absolute left-3 top-3 z-[500] flex flex-col gap-2">
      <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-md">
        <button
          className={buttonClass}
          title="Zoom in"
          onClick={() => map?.zoomIn()}
        >
          <span className="text-xl leading-none">+</span>
        </button>

        <div className="h-px bg-slate-200" />

        <button
          className={buttonClass}
          title="Zoom out"
          onClick={() => map?.zoomOut()}
        >
          <span className="text-xl leading-none">−</span>
        </button>
      </div>

      <div className="flex flex-col gap-1.5">
        <button
          className={buttonClass}
          title="Default map view"
          onClick={onDefaultView}
        >
          <Home size={17} />
        </button>

        <button
          className={buttonClass}
          title="My location"
          onClick={onLocate}
        >
          <LocateFixed size={17} />
        </button>

        <button
          className={buttonClass}
          title={isFullscreen ? 'Exit full screen' : 'Full screen'}
          onClick={onToggleFullscreen}
        >
          {isFullscreen ? <Minimize size={17} /> : <Maximize size={17} />}
        </button>
      </div>

      <div className="flex flex-col gap-1.5">
        <button
          className={`${buttonClass} ${
            measureMode === 'distance'
              ? 'border-[#075985] bg-blue-50 text-[#075985]'
              : ''
          }`}
          title="Measure distance"
          onClick={() =>
            setMeasureMode(measureMode === 'distance' ? null : 'distance')
          }
        >
          <Ruler size={17} />
        </button>

        <button
          className={`${buttonClass} ${
            measureMode === 'area'
              ? 'border-[#075985] bg-blue-50 text-[#075985]'
              : ''
          }`}
          title="Measure area"
          onClick={() =>
            setMeasureMode(measureMode === 'area' ? null : 'area')
          }
        >
          <Square size={16} />
        </button>

        {measureMode && (
          <button
            className={buttonClass}
            title="Clear measurement"
            onClick={clearMeasurement}
          >
            <RotateCcw size={16} />
          </button>
        )}
      </div>
    </div>
  );
}

export default function GISMap() {
  const [gisLayers, setGisLayers] = useState([]);
  const [geoData, setGeoData] = useState({});
  const [visibleLayers, setVisibleLayers] = useState({});
  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState([]);
  const [panelOpen, setPanelOpen] = useState(false);
  const [activeBasemap, setActiveBasemap] = useState('standard');
  const [searchText, setSearchText] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [measureMode, setMeasureMode] = useState(null);
  const [measurementPoints, setMeasurementPoints] = useState([]);
  const [cursorPosition, setCursorPosition] = useState(null);
  const [map, setMap] = useState(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const mapWrapperRef = useRef(null);

  useEffect(() => {
    let isMounted = true;

    async function loadGISData() {
      setLoading(true);
      setErrors([]);

      try {
        const { data: layers, error: layersError } = await supabase
          .from('gis_layers')
          .select(
            'id, name, category, description, feature_count, is_visible, is_published, created_at, style_config'
          )
          .eq('is_published', true)
          .eq('is_visible', true)
          .order('created_at', { ascending: false });

        if (layersError) throw layersError;

        const publicLayers = layers || [];
        const loadedData = {};

        if (publicLayers.length > 0) {
          const layerIds = publicLayers.map((layer) => layer.id);
          const allFeatureRows = [];
          const pageSize = 1000;
          let offset = 0;

          while (true) {
            const { data: featurePage, error: featuresError } = await supabase
              .from('gis_features')
              .select('layer_id, feature_order, geometry, properties')
              .in('layer_id', layerIds)
              .order('layer_id', { ascending: true })
              .order('feature_order', { ascending: true })
              .range(offset, offset + pageSize - 1);

            if (featuresError) throw featuresError;

            const rows = featurePage || [];
            allFeatureRows.push(...rows);

            if (rows.length < pageSize) break;

            offset += pageSize;
          }

          publicLayers.forEach((layer) => {
            const layerFeatures = allFeatureRows
              .filter((feature) => feature.layer_id === layer.id)
              .map((feature) => ({
                type: 'Feature',
                geometry: feature.geometry,
                properties: feature.properties || {},
              }));

            loadedData[layer.id] = {
              type: 'FeatureCollection',
              features: layerFeatures,
            };
          });
        }

        if (!isMounted) return;

        setGisLayers(publicLayers);
        setGeoData(loadedData);

        setVisibleLayers(
          Object.fromEntries(
            publicLayers.map((layer) => [layer.id, true])
          )
        );
      } catch (error) {
        if (!isMounted) return;

        setErrors([
          error.message || 'Unable to load GIS data from Supabase.',
        ]);

        setGisLayers([]);
        setGeoData({});
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadGISData();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));

      setTimeout(() => {
        map?.invalidateSize();
      }, 100);
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);

    return () => {
      document.removeEventListener(
        'fullscreenchange',
        handleFullscreenChange
      );
    };
  }, [map]);

  const activeLayers = useMemo(
    () =>
      gisLayers
        .filter(
          (layer) => visibleLayers[layer.id] && geoData[layer.id]
        )
        .map((layer, index) => ({
          ...layer,
          data: geoData[layer.id],
          style: getLayerStyle(layer, index),
        })),
    [gisLayers, geoData, visibleLayers]
  );

  const toggleLayer = (id) => {
    setVisibleLayers((previous) => ({
      ...previous,
      [id]: !previous[id],
    }));
  };

  const handleMapReady = useCallback(
    (mapInstance) => setMap(mapInstance),
    []
  );

  const handleMapMove = useCallback(
    (latlng) => setCursorPosition(latlng),
    []
  );

  const handleMapClick = useCallback(
    (latlng) => {
      if (measureMode) {
        setMeasurementPoints((previous) => [...previous, latlng]);
      }
    },
    [measureMode]
  );

  const goToDefaultView = () => {
    if (!map) return;
    map.setView(DEFAULT_CENTER, DEFAULT_ZOOM);
  };

  const locateMe = () => {
    if (!navigator.geolocation) {
      window.alert('Your browser does not support location services.');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        map?.setView([coords.latitude, coords.longitude], 16);
      },
      () => {
        window.alert(
          'Location access was not available. Please allow location permission in your browser.'
        );
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
      }
    );
  };

  const toggleFullscreen = async () => {
    const element = mapWrapperRef.current;

    if (!element) return;

    try {
      if (!document.fullscreenElement) {
        await element.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      window.alert('Full screen is not available in this browser.');
    }
  };

  const searchLocation = async (event) => {
    event.preventDefault();

    const query = searchText.trim();

    if (!query) return;

    setSearching(true);
    setSearchError('');

    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(query)}`
      );

      if (!response.ok) {
        throw new Error('Search service is unavailable.');
      }

      const results = await response.json();

      if (!results.length) {
        throw new Error('No matching location found.');
      }

      const result = results[0];

      map?.setView(
        [Number(result.lat), Number(result.lon)],
        15
      );
    } catch (error) {
      setSearchError(
        error.message || 'Unable to search this location.'
      );
    } finally {
      setSearching(false);
    }
  };

  const clearMeasurement = () => {
    setMeasurementPoints([]);
  };

  const currentBasemap =
    BASEMAPS.find((item) => item.id === activeBasemap) ||
    BASEMAPS[0];

  const distanceMeters = measurementPoints.reduce(
    (total, point, index) => {
      if (index === 0) return total;

      return (
        total +
        measurementPoints[index - 1].distanceTo(point)
      );
    },
    0
  );

  const areaSquareMeters = calculateArea(measurementPoints);

  const measurementLabel =
    measureMode === 'distance'
      ? formatDistance(distanceMeters)
      : areaSquareMeters >= 1000000
        ? `${(areaSquareMeters / 1000000).toFixed(3)} km²`
        : `${areaSquareMeters.toFixed(1)} m²`;

  return (
    <main className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white px-4 py-3">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-teal-700">
              Water and Sanitation Agency, Jhang
            </p>

            <h1 className="mt-0.5 text-xl font-bold text-[#061D33] sm:text-2xl">
              GIS Mapping System
            </h1>
          </div>

          <Link
            to="/admin-login"
            className="shrink-0 rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-[#073B5C] transition hover:border-[#075985] hover:bg-slate-50"
          >
            Admin Login
          </Link>
        </div>
      </header>

      <section className="mx-auto max-w-[1600px] px-3 py-3 sm:px-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-800">
              Interactive GIS Map
            </h2>

            <p className="text-xs text-slate-500">
              {Object.keys(geoData).length} of {gisLayers.length} layers loaded
              {measureMode
                ? ` · ${
                    measureMode === 'distance'
                      ? 'Distance measurement active'
                      : 'Area measurement active'
                  }`
                : ''}
            </p>
          </div>

          <form
            onSubmit={searchLocation}
            className="flex w-full max-w-md gap-2"
          >
            <div className="relative min-w-0 flex-1">
              <Search
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                size={16}
              />

              <input
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                placeholder="Search a place or address..."
                className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none transition focus:border-[#075985] focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <button
              type="submit"
              disabled={searching}
              className="flex h-10 items-center gap-2 rounded-lg bg-[#073B5C] px-4 text-sm font-semibold text-white hover:bg-[#075985] disabled:opacity-60"
            >
              {searching ? (
                <Loader2 className="animate-spin" size={15} />
              ) : (
                <Search size={15} />
              )}

              <span className="hidden sm:inline">Search</span>
            </button>
          </form>
        </div>

        {searchError && (
          <p className="mb-2 text-xs text-red-600" role="alert">
            {searchError}
          </p>
        )}

        {errors.length > 0 && (
          <div className="mb-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            <strong>Some GIS layers could not be loaded:</strong>

            <ul className="mt-1 list-inside list-disc">
              {errors.map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>

            <p className="mt-1">
              Please check the Supabase GIS layers and features data.
            </p>
          </div>
        )}

        {!loading && errors.length === 0 && gisLayers.length === 0 && (
          <div className="mb-2 rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-600">
            No GIS layers are currently published and visible.
          </div>
        )}

        <div
          ref={mapWrapperRef}
          className="relative isolate h-[calc(100vh-190px)] min-h-[560px] overflow-hidden rounded-xl border border-slate-300 bg-slate-100 shadow-sm"
        >
          <MapContainer
            center={DEFAULT_CENTER}
            zoom={DEFAULT_ZOOM}
            scrollWheelZoom
            zoomControl={false}
            className="h-full w-full"
          >
            <TileLayer
              key={currentBasemap.id}
              attribution={currentBasemap.attribution}
              url={currentBasemap.url}
              subdomains={currentBasemap.subdomains || 'abc'}
              maxZoom={currentBasemap.id === 'terrain' ? 17 : 19}
            />

            <ZoomControl position="bottomright" />
            <ScaleControl position="bottomleft" imperial={false} />

            <MapBridge
              onReady={handleMapReady}
              onMove={handleMapMove}
              onMapClick={handleMapClick}
              measureMode={measureMode}
            />

            <FitMapToLayers activeLayers={activeLayers} />

            {activeLayers.map((layer) => (
              <GeoJSON
                key={`${layer.id}-${layer.style.pointColor}-${layer.style.lineColor}-${layer.style.polygonFillColor}-${layer.style.polygonBorderColor}`}
                data={layer.data}
                onEachFeature={handleFeature}
                style={(feature) => featureStyle(feature, layer.style)}
                pointToLayer={(feature, latlng) =>
                  L.circleMarker(latlng, {
                    radius: 7,
                    color: layer.style.pointColor,
                    weight: 1.5,
                    fillColor: layer.style.pointColor,
                    fillOpacity: 0.9,
                  })
                }
              />
            ))}

            {measurementPoints.length > 0 && (
              <>
                <Polyline
                  positions={measurementPoints}
                  pathOptions={{
                    color: '#e11d48',
                    weight: 3,
                    dashArray: '7 6',
                  }}
                />

                {measureMode === 'area' &&
                  measurementPoints.length >= 3 && (
                    <Polygon
                      positions={measurementPoints}
                      pathOptions={{
                        color: '#e11d48',
                        weight: 2,
                        fillColor: '#fb7185',
                        fillOpacity: 0.16,
                      }}
                    />
                  )}

                {measurementPoints.map((point, index) => (
                  <CircleMarker
                    key={`${point.lat}-${point.lng}-${index}`}
                    center={point}
                    radius={4}
                    pathOptions={{
                      color: '#9f1239',
                      fillColor: '#fff',
                      fillOpacity: 1,
                      weight: 2,
                    }}
                  />
                ))}
              </>
            )}
          </MapContainer>

          <MapTools
            map={map}
            onDefaultView={goToDefaultView}
            onLocate={locateMe}
            onToggleFullscreen={toggleFullscreen}
            isFullscreen={isFullscreen}
            measureMode={measureMode}
            setMeasureMode={(mode) => {
              setMeasureMode(mode);
              setMeasurementPoints([]);
            }}
            clearMeasurement={clearMeasurement}
          />

          <button
            type="button"
            onClick={() => setPanelOpen((open) => !open)}
            className="absolute right-3 top-3 z-[600] flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 shadow-md transition hover:bg-slate-50"
            aria-expanded={panelOpen}
          >
            <Layers size={17} />
            <span>Layers</span>
          </button>

          {panelOpen && (
            <aside className="absolute bottom-3 right-3 top-16 z-[550] w-[min(340px,calc(100%-24px))] overflow-y-auto rounded-xl border border-slate-200 bg-white/95 p-3 shadow-xl backdrop-blur-sm">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#061D33]">
                  Map Layers
                </h3>

                <button
                  onClick={() => setPanelOpen(false)}
                  className="rounded-md p-1 text-slate-500 hover:bg-slate-100"
                  aria-label="Close controls"
                >
                  <X size={17} />
                </button>
              </div>

              <section className="rounded-lg border border-slate-200 bg-white p-3">
                <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-700">
                  Layers
                </h4>

                <div className="space-y-2">
                  {gisLayers.map((layer) => (
                    <label
                      key={layer.id}
                      className="flex cursor-pointer items-center gap-2.5 text-[13px] font-normal text-slate-700"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(visibleLayers[layer.id])}
                        onChange={() => toggleLayer(layer.id)}
                        disabled={!geoData[layer.id]}
                        className="h-3.5 w-3.5 shrink-0 cursor-pointer accent-[#075985] disabled:cursor-not-allowed disabled:opacity-40"
                      />

                      <span>{layer.name}</span>

                      {!geoData[layer.id] && !loading && (
                        <span className="ml-auto text-[10px] text-slate-400">
                          Unavailable
                        </span>
                      )}
                    </label>
                  ))}
                </div>

                {loading && (
                  <p className="mt-2 text-[11px] text-slate-400">
                    Loading layer data...
                  </p>
                )}
              </section>

              <section className="mt-3 rounded-lg border border-slate-200 bg-white p-3">
                <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-700">
                  Basemap
                </h4>

                <div className="space-y-1">
                  {BASEMAPS.map((basemap) => (
                    <button
                      key={basemap.id}
                      onClick={() => setActiveBasemap(basemap.id)}
                      className={`flex w-full items-start gap-2 rounded-md px-2 py-2 text-left transition ${
                        activeBasemap === basemap.id
                          ? 'bg-blue-50 text-[#073B5C]'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                          activeBasemap === basemap.id
                            ? 'border-[#075985] bg-[#075985] text-white'
                            : 'border-slate-300'
                        }`}
                      >
                        {activeBasemap === basemap.id && (
                          <Check size={10} />
                        )}
                      </span>

                      <span className="min-w-0">
                        <span className="block text-xs font-semibold">
                          {basemap.name}
                        </span>

                        <span className="mt-0.5 block text-[10px] leading-4 text-slate-500">
                          {basemap.description}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            </aside>
          )}

          {measureMode && (
            <div className="absolute bottom-12 left-3 z-[520] max-w-[calc(100%-24px)] rounded-lg border border-rose-200 bg-white/95 px-3 py-2 text-xs text-slate-700 shadow-md">
              <div className="font-semibold text-rose-700">
                {measureMode === 'distance'
                  ? 'Distance measurement'
                  : 'Area measurement'}
              </div>

              <div className="mt-0.5">
                {measurementPoints.length} points · {measurementLabel}
              </div>

              <div className="mt-0.5 text-[10px] text-slate-500">
                Click on the map to add points. Select the active tool again to stop.
              </div>
            </div>
          )}

          {cursorPosition && (
            <div className="absolute bottom-2 left-1/2 z-[450] hidden -translate-x-1/2 rounded-md bg-white/90 px-2 py-1 text-[10px] tabular-nums text-slate-600 shadow sm:block">
              {cursorPosition.lat.toFixed(5)}, {cursorPosition.lng.toFixed(5)}
            </div>
          )}

          {loading && (
            <div className="absolute bottom-3 right-3 z-[450] flex items-center gap-2 rounded-md bg-white/95 px-3 py-2 text-xs text-slate-600 shadow">
              <Loader2 size={14} className="animate-spin" />
              Loading GIS data...
            </div>
          )}
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500">
          <span className="flex items-center gap-1">
            <MapPin size={11} />
            WASA Jhang GIS view
          </span>

          <span>Basemap credits are displayed on the map.</span>
        </div>
      </section>
    </main>
  );
}
